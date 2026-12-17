// Runs every CSV in tests/fixtures/cases/ and checks it against the hand-worked answer in tests/cases.js.
// On top of each case's own answer, EVERY file must also satisfy the general rules at the bottom
// (no row lost, no formulas in the CSV, no markup in the HTML, ...).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { prepareBytes, evaluate, UNASSIGNED_KEY } from '../src/core/pipeline.js';
import { UserError } from '../src/core/errors.js';
import { parseCsv } from '../src/core/csv.js';
import { allManagersCsv, managerCsv, managerEmailHtml, managerHtmlDocument, emailBodyText, emailSubject, mailtoUrl } from '../src/core/export.js';
import './make-fixtures.js'; // the CSV files are not kept in git: write them fresh from cases.js
import { CASES, AS_OF, caseFileName, caseBytes } from './cases.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'cases');
const sorted = (a) => [...a].sort();

test('the CSV files on disk are exactly the ones in cases.js (run: node tests/make-fixtures.js)', () => {
  const onDisk = sorted(readdirSync(dir));
  assert.deepEqual(onDisk, sorted(CASES.map(caseFileName)));
  for (const c of CASES) {
    const disk = new Uint8Array(readFileSync(join(dir, caseFileName(c))));
    assert.deepEqual(Buffer.from(disk), Buffer.from(caseBytes(c)), `${caseFileName(c)} is out of date`);
  }
});

for (const c of CASES) {
  test(`${c.id}: ${c.title}`, () => {
    const bytes = new Uint8Array(readFileSync(join(dir, caseFileName(c))));
    const asOf = c.asOf || AS_OF;
    const ex = c.expect;

    if (ex.error) {
      assert.throws(
        () => prepareBytes(bytes),
        (e) => {
          assert.ok(e instanceof UserError, 'should be a plain-English UserError, got: ' + e);
          assert.equal(e.code, ex.error);
          if (ex.messageHas) assert.ok(e.message.includes(ex.messageHas), `message should mention "${ex.messageHas}": ${e.message}`);
          assert.ok(!/at .*\.js|undefined|\[object/.test(e.message), 'message must be plain English');
          return true;
        }
      );
      return;
    }

    const prepared = prepareBytes(bytes);
    const report = evaluate(prepared, { asOf, urgency: c.urgency || {} });
    const byKey = (k) => report.managers.find((m) => m.key === k);
    const names = (list) => list.map((a) => a.name);

    // ---- this case's own answer ----
    if (ex.ledger) {
      const L = report.ledger;
      assert.deepEqual({ rowsIn: L.rowsIn, stuck: L.stuck, ok: L.ok, final: L.final, cantTell: L.cantTell, mergedAway: L.mergedAway }, ex.ledger);
    }
    for (const field of ['stuck', 'cantTell']) {
      if (!ex[field]) continue;
      for (const [key, want] of Object.entries(ex[field])) {
        const g = byKey(key);
        assert.ok(g, `manager "${key}" should exist`);
        assert.deepEqual(sorted(names(g[field])), sorted(want), `${field} for ${key}`);
      }
      for (const g of report.managers) {
        if (!(g.key in ex[field])) assert.equal(g[field].length, 0, `${g.key} should have no ${field} rows`);
      }
    }
    if (ex.managerNames) assert.deepEqual(sorted(report.managers.filter((m) => !m.isUnassigned).map((m) => m.name)), sorted(ex.managerNames));
    if (ex.names) assert.deepEqual(sorted(prepared.apps.map((a) => a.name)), sorted(ex.names));
    const app = (name) => prepared.apps.find((a) => a.name === name);
    for (const [code, text] of Object.entries(ex.warningItemHas || {})) assert.ok(prepared.warnings.find((w) => w.code === code).items.some((i) => i.text.includes(text)), `a ${code} item should say "${text}"`);
    for (const [n, iso] of Object.entries(ex.dates || {})) assert.equal(app(n).iso, iso, `date of ${n}`);
    for (const [n, e] of Object.entries(ex.emails || {})) assert.equal(app(n).email, e, `email of ${n}`);
    for (const [n, j] of Object.entries(ex.jobs || {})) assert.equal(app(n).job, j, `job of ${n}`);
    for (const [n, s] of Object.entries(ex.statuses || {})) assert.equal(app(n).statusRaw, s, `status of ${n}`);
    const judged = report.managers.flatMap((m) => [...m.stuck, ...m.cantTell]);
    for (const [n, text] of Object.entries(ex.problems || {})) {
      if (text === undefined) continue;
      assert.ok(judged.find((a) => a.name === n).problem.includes(text), `problem for ${n} should say "${text}"`);
    }
    for (const [n, d] of Object.entries(ex.days || {})) assert.equal(judged.find((a) => a.name === n).days, d, `days of ${n}`);
    if (ex.delimiter) assert.equal(prepared.meta.delimiter, ex.delimiter);
    if (ex.encoding) assert.equal(prepared.meta.encoding, ex.encoding);
    if (ex.unknownColumns) assert.deepEqual(prepared.meta.unknownColumns, ex.unknownColumns);
    if (ex.multiJobPeople !== undefined) assert.equal(prepared.meta.multiJobPeople, ex.multiJobPeople);

    const codes = prepared.warnings.map((w) => w.code);
    for (const w of ex.warnings || []) assert.ok(codes.includes(w), `should warn: ${w} (got ${codes.join(', ') || 'nothing'})`);
    for (const w of ex.noWarnings || []) assert.ok(!codes.includes(w), `should not warn: ${w}`);
    if (ex.exactWarnings) assert.deepEqual(codes, ex.exactWarnings);
    for (const [code, text] of Object.entries(ex.warningTitleHas || {})) assert.ok(prepared.warnings.find((w) => w.code === code).title.includes(text));
    for (const [code, n] of Object.entries(ex.warningItemCount || {})) assert.equal(prepared.warnings.find((w) => w.code === code).items.length, n);
    for (const bad of ex.htmlNotContains || []) {
      for (const g of report.managers) assert.ok(!managerEmailHtml(g, report).includes(bad), `HTML must not contain ${bad}`);
    }

    // ---- rules every file must satisfy ----

    // 1. Nothing lost: every data row in the file is either an application or a merged duplicate, exactly once.
    const fileLines = parseCsv(new TextDecoder(prepared.meta.encoding === 'Windows-1252' ? 'windows-1252' : 'utf-8').decode(stripBom(bytes))).records.slice(1).map((r) => r.line);
    const accounted = [...prepared.apps.map((a) => a.line), ...prepared.merged.map((m) => m.line)];
    for (const m of prepared.merged) assert.ok(prepared.apps.some((a) => a.line === m.keptLine && a.lines.includes(m.line)), 'a merged row points at the row that kept it');
    if (prepared.meta.encoding === 'UTF-8' || prepared.meta.encoding === 'Windows-1252') {
      assert.deepEqual(sorted(accounted.map(String)), sorted(fileLines.map(String)), 'every row of the file must be accounted for exactly once');
    }
    assert.equal(accounted.length, prepared.meta.rowsIn);
    assert.equal(report.ledger.balanced, true, 'ledger must add up');

    // 2. Every verdict follows the numbers.
    for (const g of report.managers) {
      for (const a of g.stuck) {
        assert.ok(a.days > a.limit, `${a.name}: ${a.days} days must be over limit ${a.limit}`);
        assert.equal(a.overdue, a.days - a.limit);
        assert.ok(a.why && a.action, 'stuck rows say why and what to do');
      }
      for (const a of g.cantTell) assert.ok(a.problem, 'could-not-check rows say why');
      const od = g.stuck.map((a) => a.overdue);
      assert.deepEqual(od, [...od].sort((x, y) => y - x), 'most overdue first');
    }

    // 3. Downloads are safe and complete.
    const all = allManagersCsv(report);
    assert.ok(all.startsWith('﻿'), 'CSV starts with a BOM so Excel reads it as UTF-8');
    const cells = parseCsv(all.slice(1)).records.flatMap((r) => r.cells);
    for (const cell of cells) assert.ok(!/^[=+\-@\t\r]/.test(cell), `cell could run as a formula: ${cell}`);
    assert.equal(parseCsv(all.slice(1)).records.length - 1, report.ledger.stuck + report.ledger.cantTell, 'CSV has one line per stuck / could-not-check candidate');
    for (const g of report.managers) {
      managerCsv(g);
      const html = managerHtmlDocument(g, report);
      assert.ok(!/<(script|img|iframe|svg|a )/i.test(html), 'no tags from the file can reach the HTML as real tags');
      assert.ok(html.includes('<!DOCTYPE html>'));
      const url = mailtoUrl('a@b.co', emailSubject(g, report), emailBodyText(g, report));
      assert.ok(url.length < 2000, `email link too long: ${url.length}`);
    }

    // 4. Same input, same answer.
    assert.deepEqual(JSON.parse(JSON.stringify(evaluate(prepared, { asOf, urgency: c.urgency || {} }))), JSON.parse(JSON.stringify(report)));
  });
}

function stripBom(bytes) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return bytes.subarray(3);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2);
  return bytes;
}
