// The seven messy datasets (tests/make-messy-datasets.js): every one must be read without a crash,
// every row accounted for, and the downloads must be safe. Counts are fixed because the files are the same every time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import './make-messy-datasets.js'; // writes datasets/ fresh (the CSV files are not kept in git)
import { prepareBytes, evaluate, UNASSIGNED_KEY } from '../src/core/pipeline.js';
import { parseCsv } from '../src/core/csv.js';
import { allManagersCsv, managerHtmlDocument } from '../src/core/export.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'datasets');
const load = (name) => new Uint8Array(readFileSync(join(dir, name)));
const AS_OF = '2026-11-30';

const FILES = [
  { name: '01-european-excel-export.csv', rowsIn: 66, extra: (p) => {
    assert.equal(p.meta.encoding, 'Windows-1252');
    assert.equal(p.meta.delimiter, ';');
    assert.ok(!p.warnings.some((w) => w.code === 'bad_date'), 'US dates in this file are all readable');
    for (const n of ['José Núñez', 'Zoë Müller', 'Søren Ångström']) assert.ok(p.apps.some((a) => a.name === n), `${n} must survive the accents`);
    assert.equal(p.merged.filter((m) => m.identical).length, 2);
  } },
  { name: '02-copy-paste-chaos.csv', rowsIn: 97, extra: (p, r) => {
    assert.ok(['jordan reyes', 'casey nguyen'].every((k) => r.managers.some((m) => m.key === k)), 'spelling variants collapse into the two real managers');
    assert.ok(p.warnings.some((w) => w.code === 'manager_variants'));
    assert.ok(p.apps.some((a) => a.statusRaw === 'Applied'), 'status aliases are kept as typed but understood');
    assert.ok(r.managers.every((m) => !/plumber|electrician|technician|assistant|rep/i.test(m.name)), 'no job title ended up as a manager');
  } },
  { name: '03-duplicates-and-multi-job.csv', rowsIn: 51, extra: (p) => {
    assert.ok(p.merged.length >= 15, 'many duplicates merged: ' + p.merged.length);
    assert.equal(p.meta.multiJobPeople, 5);
    assert.ok(p.warnings.some((w) => w.code === 'duplicate_conflict'));
    assert.ok(p.warnings.some((w) => w.code === 'duplicate_exact'));
  } },
  { name: '04-date-disasters.csv', rowsIn: 39, extra: (p, r) => {
    assert.ok(p.warnings.find((w) => w.code === 'bad_date').items.some((i) => i.text.includes('looks like day/month/year')), 'day/month dates are explained');
    assert.ok(p.warnings.some((w) => w.code === 'bad_date'));
    assert.ok(r.ledger.cantTell >= 15, 'unreadable and future dates are reported, not guessed: ' + r.ledger.cantTell);
  } },
  { name: '05-ten-thousand-rows.csv', rowsIn: 10000, extra: () => {} },
  { name: '06-broken-and-hostile.csv', rowsIn: 27, extra: (p, r) => {
    assert.ok(p.warnings.some((w) => w.code === 'bad_quote'), 'the unclosed quote is reported');
    assert.ok(p.warnings.some((w) => w.code === 'blank_lines'));
    assert.ok(p.warnings.some((w) => w.code === 'duplicate_columns'));
    assert.ok(r.managers.every((m) => m.isUnassigned || ['jordan reyes', 'casey nguyen'].includes(m.key)), 'hostile rows did not invent managers');
  } },
  { name: '07-a-real-monday.csv', rowsIn: 154, extra: (p, r) => {
    assert.ok(r.managers.find((m) => m.key === 'jordan reyes').stuck.length > 0);
    assert.ok(r.managers.find((m) => m.key === UNASSIGNED_KEY).stuck.length > 0);
    assert.ok(p.warnings.some((w) => w.code === 'unknown_status'));
  } },
];

for (const f of FILES) {
  test(`dataset ${f.name}: read without a crash, every row accounted for, safe to download`, () => {
    const bytes = load(f.name);
    const prepared = prepareBytes(bytes);
    const report = evaluate(prepared, { asOf: AS_OF, urgency: {} });

    assert.equal(report.ledger.rowsIn, f.rowsIn);
    assert.equal(report.ledger.balanced, true, 'rows in must equal rows placed');
    assert.equal(prepared.apps.length + prepared.merged.length, f.rowsIn);

    // each application and each merged row points at a real line of the file, once
    const text = new TextDecoder(prepared.meta.encoding === 'Windows-1252' ? 'windows-1252' : 'utf-8').decode(bytes);
    const fileLines = parseCsv(text.replace(/^﻿/, '')).records.slice(1).map((r) => r.line);
    const placed = [...prepared.apps.map((a) => a.line), ...prepared.merged.map((m) => m.line)];
    assert.deepEqual([...placed].sort((a, b) => a - b), [...fileLines].sort((a, b) => a - b), 'every data row accounted for exactly once');

    // downloads are safe whatever the file contained
    const cells = parseCsv(allManagersCsv(report).slice(1)).records.flatMap((r) => r.cells);
    for (const c of cells) assert.ok(!/^[=+\-@\t\r]/.test(c), `a cell could run as a formula: ${c.slice(0, 40)}`);
    for (const g of report.managers) assert.ok(!/<(script|img|iframe|svg)/i.test(managerHtmlDocument(g, report)), 'no tag from the file reaches the page');

    // every stuck row follows from the numbers
    for (const g of report.managers) for (const a of g.stuck) assert.ok(a.days > a.limit);

    f.extra(prepared, report);
  });
}
