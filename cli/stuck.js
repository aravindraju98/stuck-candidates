#!/usr/bin/env node
// Command-line version: same engine as the page, for checks and automation.
//   node cli/stuck.js export.csv --as-of 2026-11-30 --out out/ [--urgency job_urgency.csv]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { prepareBytes, evaluate } from '../src/core/pipeline.js';
import { parseCsv } from '../src/core/csv.js';
import { UserError } from '../src/core/errors.js';
import { todayIso, isIsoDate, prettyDate } from '../src/core/dates.js';
import { keyOf, cleanText, plural } from '../src/core/text.js';
import { normalizeUrgency } from '../src/core/rules.js';
import { managerCsv, managerHtmlDocument, allManagersCsv, safeFileName } from '../src/core/export.js';

function usage() {
  console.log('Usage: node cli/stuck.js <export.csv> [--as-of YYYY-MM-DD] [--urgency job_urgency.csv] [--out folder]');
}

function readUrgencyFile(path) {
  const { records } = parseCsv(readFileSync(path, 'utf8').replace(/^﻿/, ''));
  const out = {};
  for (const rec of records.slice(1)) {
    const job = keyOf(rec.cells[0]);
    const level = normalizeUrgency(cleanText(rec.cells[1]));
    if (job && level) out[job] = level;
    else if (job) console.log(`Note: "${cleanText(rec.cells[0])}" in the urgency file has an urgency I do not know (${cleanText(rec.cells[1]) || 'blank'}). Using Standard.`);
  }
  return out;
}

function main(argv) {
  const args = { file: null, asOf: todayIso(), out: 'out', urgency: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--as-of') args.asOf = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--urgency') args.urgency = argv[++i];
    else if (a === '--help' || a === '-h') return usage();
    else if (!args.file) args.file = a;
  }
  if (!args.file) return usage();
  if (!isIsoDate(args.asOf)) throw new UserError('bad_date', `--as-of must look like 2026-11-30, not "${args.asOf}".`);

  let bytes;
  try {
    bytes = new Uint8Array(readFileSync(args.file));
  } catch (e) {
    throw new UserError('no_file', `I could not open "${args.file}". Check the path and try again.`);
  }
  const urgency = args.urgency ? readUrgencyFile(args.urgency) : {};
  const prepared = prepareBytes(bytes);
  const report = evaluate(prepared, { asOf: args.asOf, urgency });

  mkdirSync(args.out, { recursive: true });
  for (const g of report.managers) {
    const base = join(args.out, `stuck-candidates-${safeFileName(g.name)}-${report.asOf}`);
    writeFileSync(base + '.html', managerHtmlDocument(g, report));
    writeFileSync(base + '.csv', managerCsv(g));
  }
  writeFileSync(join(args.out, `stuck-candidates-all-managers-${report.asOf}.csv`), allManagersCsv(report));

  const L = report.ledger;
  console.log(`Counted days up to ${prettyDate(report.asOf)}. File: ${args.file} (${prepared.meta.encoding}, separated by ${prepared.meta.delimiterName}).`);
  console.log(`${L.rowsIn} ${plural(L.rowsIn, 'row')} in = ${L.stuck} stuck + ${L.ok} on track + ${L.final} finished + ${L.cantTell} to check + ${L.mergedAway} merged duplicates ${L.balanced ? '(adds up)' : '(DOES NOT ADD UP)'}`);
  console.log('');
  for (const g of report.managers) console.log(`  ${g.name}: ${g.stuck.length} stuck, ${g.cantTell.length} to check`);
  console.log('');
  for (const w of prepared.warnings) console.log(`${w.level === 'warn' ? '!' : 'i'} ${w.title}${w.items.length > 1 ? ` (${w.items.length})` : ''}`);
  console.log(`\nWrote ${report.managers.length * 2 + 1} files to ${args.out}/`);
  if (!L.balanced) process.exitCode = 2;
}

try {
  main(process.argv.slice(2));
} catch (e) {
  if (e instanceof UserError) {
    console.error('Problem: ' + e.message);
    process.exitCode = 1;
  } else {
    console.error('Something unexpected went wrong: ' + (e && e.message ? e.message : e));
    process.exitCode = 3;
  }
}
