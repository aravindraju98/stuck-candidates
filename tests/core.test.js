import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { run, prepare, evaluate, prepareBytes, UNASSIGNED_KEY } from '../src/core/pipeline.js';
import { UserError } from '../src/core/errors.js';
import { parseDate } from '../src/core/dates.js';
import { managerCsv, allManagersCsv, safeCell, emailBodyText, emailSubject, mailtoUrl, managerEmailHtml, managerHtmlDocument, tooLongForEmail, EMAIL_MAX_ROWS } from '../src/core/export.js';
import { parseCsv } from '../src/core/csv.js';
import { sanitizeSettings, importSettingsText, isValidEmail } from '../src/core/settings.js';
import { DEMO_CSV, DEMO_AS_OF } from '../build/demo-data.js';

const here = dirname(fileURLToPath(import.meta.url));
// The exercise's own sample file is not kept in this repository. Put it at tests/fixtures/sample.csv to run these two checks.
const SAMPLE_SKIP = existsSync(join(here, 'fixtures', 'sample.csv')) ? false : 'exercise sample file is not in this repository';
const enc = (s) => new TextEncoder().encode(s);
const HEAD = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score';
const doRun = (csv, asOf = '2026-11-30', urgency = {}) => run(enc(csv), { asOf, urgency });
const find = (report, key) => report.managers.find((m) => m.key === key);
const names = (list) => list.map((a) => a.name).sort();

// ---------------------------------------------------------------------------
// The sample file. Expected numbers were worked out by hand from the CSV,
// row by row, and the code was only trusted once it gave the same answer.
// ---------------------------------------------------------------------------
test('sample file: totals add up and match the hand count', { skip: SAMPLE_SKIP }, () => {
  const bytes = new Uint8Array(readFileSync(join(here, 'fixtures', 'sample.csv')));
  const { prepared, report } = run(bytes, { asOf: '2026-11-30' });
  assert.deepEqual(
    { rowsIn: report.ledger.rowsIn, stuck: report.ledger.stuck, ok: report.ledger.ok, final: report.ledger.final, cantTell: report.ledger.cantTell, mergedAway: report.ledger.mergedAway },
    { rowsIn: 47, stuck: 21, ok: 14, final: 4, cantTell: 5, mergedAway: 3 }
  );
  assert.equal(report.ledger.balanced, true);

  const dana = find(report, 'dana wu');
  const mike = find(report, 'mike torres');
  const un = find(report, UNASSIGNED_KEY);
  assert.equal(dana.stuck.length, 12);
  assert.equal(mike.stuck.length, 4);
  assert.equal(un.stuck.length, 5);
  assert.equal(dana.cantTell.length, 2);
  assert.equal(mike.cantTell.length, 2);
  assert.equal(un.cantTell.length, 1);

  assert.deepEqual(names(mike.stuck), ['Hana Lee', 'Kai Brown', 'Lena Lee', 'Rosa Lopez']);
  assert.deepEqual(names(un.stuck), ['Ben Kim', 'Eli Garcia', 'Hana Nguyen', 'Hana Smith', 'Lena Lee']);

  // five rows checked by hand
  const kaiLopez = dana.stuck.find((a) => a.name === 'Kai Lopez');
  assert.equal(kaiLopez.days, 20);
  assert.equal(kaiLopez.limit, 7);
  assert.equal(kaiLopez.overdue, 13);
  assert.equal(dana.stuck[0].name, 'Kai Lopez'); // most overdue first
  const nia = dana.stuck.find((a) => a.name === 'Nia Brown');
  assert.equal(nia.days, 18); // 11/12/2026 read as 12 Nov
  const kaiBrown = mike.stuck.find((a) => a.name === 'Kai Brown');
  assert.equal(kaiBrown.days, 19);
  assert.equal(kaiBrown.limit, 3);
  const lenaSmith = dana.stuck.find((a) => a.name === 'Lena Smith');
  assert.equal(lenaSmith.days, 3);
  assert.equal(lenaSmith.overdue, 1);
  // exactly at the limit is not stuck: Carla Patel, Assessment Completed, 2 days, limit 2
  assert.equal(dana.stuck.some((a) => a.name === 'Carla Patel'), false);

  // the Rosa Lopez (Plumber) conflict: latest row wins, and the user is told
  const warn = prepared.warnings.find((w) => w.code === 'duplicate_conflict');
  assert.equal(warn.items.length, 2);
  assert.ok(prepared.warnings.some((w) => w.code === 'duplicate_exact'));
});

test('sample file: urgency per job changes the answer', { skip: SAMPLE_SKIP }, () => {
  const bytes = new Uint8Array(readFileSync(join(here, 'fixtures', 'sample.csv')));
  const std = run(bytes, { asOf: '2026-11-30' }).report;
  const urgent = run(bytes, { asOf: '2026-11-30', urgency: { 'hvac technician': 'urgent' } }).report;
  const relaxed = run(bytes, { asOf: '2026-11-30', urgency: { 'office assistant': 'relaxed' } }).report;
  // Hana Lopez, HVAC, Send Assessment, 5 days: fine at 7, stuck at urgent 3
  assert.equal(find(std, 'mike torres').stuck.some((a) => a.name === 'Hana Lopez'), false);
  assert.equal(find(urgent, 'mike torres').stuck.some((a) => a.name === 'Hana Lopez'), true);
  // relaxed gives Office Assistant candidates more time, so fewer are stuck
  assert.ok(find(relaxed, 'dana wu').stuck.length < find(std, 'dana wu').stuck.length);
  assert.equal(urgent.ledger.balanced, true);
  assert.equal(relaxed.ledger.balanced, true);
});


// ---------------------------------------------------------------------------
// The made-up demo data (build/demo-data.js). Counted by hand, row by row.
// ---------------------------------------------------------------------------
test('demo data: matches the hand count, and the urgency setting changes it', () => {
  const { prepared, report } = run(enc(DEMO_CSV), { asOf: DEMO_AS_OF });
  assert.deepEqual(
    { rowsIn: report.ledger.rowsIn, stuck: report.ledger.stuck, ok: report.ledger.ok, final: report.ledger.final, cantTell: report.ledger.cantTell, mergedAway: report.ledger.mergedAway },
    { rowsIn: 26, stuck: 13, ok: 7, final: 2, cantTell: 2, mergedAway: 2 }
  );
  assert.equal(report.ledger.balanced, true);
  assert.deepEqual([...names(find(report, 'jordan reyes').stuck)].sort(), ['Dario Costa', 'Jonas Weber', 'Luis Ortega', 'Noah Baker', 'Priya Shah', 'Tess Romero']);
  assert.deepEqual([...names(find(report, 'casey nguyen').stuck)].sort(), ['Ada Pierce', 'Dario Costa', 'Elena Vega', 'Hugo Park', 'Ravi Menon']);
  assert.deepEqual([...names(find(report, UNASSIGNED_KEY).stuck)].sort(), ['Kofi Mensah', 'Nina Frost']);
  assert.deepEqual(names(find(report, 'jordan reyes').cantTell), ['Zara Quinn']);
  assert.deepEqual(names(find(report, 'casey nguyen').cantTell), ['Felix Grant']);
  // Mei Tanaka: the later row (New candidate, 29 Nov) wins over the earlier Offer Sent row, and she is not stuck
  assert.equal(prepared.apps.find((a) => a.name === 'Mei Tanaka').statusRaw, 'New candidate');
  assert.equal(find(report, 'jordan reyes').stuck.some((a) => a.name === 'Mei Tanaka'), false);
  // Maya Chen (HVAC, Send Assessment, 3 days): Urgent allows 3 days, and 3 is not MORE than 3, so she is still fine
  const urgent = run(enc(DEMO_CSV), { asOf: DEMO_AS_OF, urgency: { 'hvac technician': 'urgent' } }).report;
  assert.equal(urgent.ledger.balanced, true);
  assert.equal(find(urgent, 'jordan reyes').stuck.some((a) => a.name === 'Maya Chen'), false);
  // Luis Ortega (HVAC, Interview Scheduled, 20 days) is stuck either way, and Mei Tanaka (1 day) is fine either way
  assert.equal(find(urgent, 'jordan reyes').stuck.some((a) => a.name === 'Luis Ortega'), true);
});

test('stuck rows are tinted: amber when up to 3 days over the limit, red when more', () => {
  const { report } = run(enc(DEMO_CSV), { asOf: DEMO_AS_OF });
  const casey = find(report, 'casey nguyen'); // Hugo Park is 3 over, Ravi Menon 1 over, Elena Vega 9 over
  const html = managerEmailHtml(casey, report);
  const rowOf = (name) => html.split('<tr>').find((r) => r.includes(name));
  assert.ok(rowOf('Hugo Park').includes('background:#fff6e5'), 'exactly 3 over is amber');
  assert.ok(rowOf('Ravi Menon').includes('background:#fff6e5'));
  assert.ok(rowOf('Elena Vega').includes('background:#fdecea'), '9 over is red');
  assert.ok(!rowOf('Elena Vega').includes('#fff6e5'));
  assert.ok(html.includes('Amber: up to 3 days over the limit'), 'the page explains the colours');
  // nothing stuck: no legend
  const quiet = find(run(enc(DEMO_CSV), { asOf: '2026-11-01' }).report, 'casey nguyen');
  assert.ok(!managerEmailHtml(quiet, run(enc(DEMO_CSV), { asOf: '2026-11-01' }).report).includes('Amber:'));
});

test('the candidate email is its own column, in the stuck table and the could-not-check table', () => {
  const csv = [HEAD, 'Ann A,ann@example.com,Plumber,Mike,New candidate,2026-11-01,', 'No Mail,,Plumber,Mike,New candidate,2026-11-01,', 'Odd O,odd@example.com,Plumber,Mike,New candidate,,'].join('\n');
  const { report } = doRun(csv);
  const html = managerEmailHtml(find(report, 'mike'), report);
  const headers = [...html.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(headers.slice(0, 3), ['Candidate', 'Email', 'Job']); // stuck table
  assert.deepEqual(headers.slice(6, 9), ['Candidate', 'Email', 'Job']); // could-not-check table
  const cells = (name) => html.split('<tr>').find((r) => r.includes(name)).split('</td>').map((c) => c.replace(/<[^>]*>/g, ''));
  assert.equal(cells('Ann A')[1], 'ann@example.com');
  assert.ok(!cells('Ann A')[0].includes('ann@example.com'), 'email is no longer under the name');
  assert.equal(cells('No Mail')[1], 'no email');
  assert.equal(cells('Odd O')[1], 'odd@example.com');
});

test('exports carry the email column too: CSV, downloaded HTML page and the all-managers CSV', () => {
  const csv = [HEAD, 'Ann A,ann@example.com,Plumber,Mike,New candidate,2026-11-01,', 'No Mail,,Plumber,Mike,New candidate,2026-11-01,'].join('\n');
  const { report } = doRun(csv);
  const g = find(report, 'mike');
  for (const text of [managerCsv(g), allManagersCsv(report)]) {
    const rows = parseCsv(text.replace('\ufeff', '')).records.map((r) => r.cells);
    assert.deepEqual(rows[0].slice(0, 4), ['List', 'Hiring Manager', 'Candidate', 'Email']);
    assert.equal(rows.find((r) => r[2] === 'Ann A')[3], 'ann@example.com');
    assert.equal(rows.find((r) => r[2] === 'No Mail')[3], '');
  }
  const page = managerHtmlDocument(g, report);
  assert.ok(page.includes('>Email</th>') && page.includes('>ann@example.com</td>') && page.includes('no email'));
  assert.ok(!/white-space:normal|word-break:break-all/.test(page), 'addresses are kept whole');
});

test('a list of more than 10 rows is too long for email (stuck plus could-not-check); 10 is fine', () => {
  assert.equal(EMAIL_MAX_ROWS, 10);
  const mk = (stuck, cantTell) => {
    const rows = [HEAD];
    for (let i = 0; i < stuck; i++) rows.push(`S${i},s${i}@x.com,Plumber,Mike,New candidate,2026-11-01,`);
    for (let i = 0; i < cantTell; i++) rows.push(`C${i},c${i}@x.com,Plumber,Mike,New candidate,,`);
    return find(doRun(rows.join('\n')).report, 'mike');
  };
  assert.equal(tooLongForEmail(mk(10, 0)), false, 'exactly 10 stuck is fine');
  assert.equal(tooLongForEmail(mk(11, 0)), true, '11 stuck is too long');
  assert.equal(tooLongForEmail(mk(6, 4)), false, '6 stuck + 4 could-not-check = 10 is fine');
  assert.equal(tooLongForEmail(mk(6, 5)), true, '6 + 5 = 11 is too long: the email would hold both lists');
  assert.equal(tooLongForEmail(mk(0, 11)), true);
});

// ---------------------------------------------------------------------------
// Boundaries
// ---------------------------------------------------------------------------
test('stuck means MORE than the limit', () => {
  const csv = [
    HEAD,
    'A One,a@x.com,Plumber,Mike,Assessment Completed,2026-11-28,', // 2 days: ok
    'B Two,b@x.com,Plumber,Mike,Assessment Completed,2026-11-27,', // 3 days: stuck
    'C Three,c@x.com,Plumber,Mike,New candidate,2026-11-23,', // 7 days: ok
    'D Four,d@x.com,Plumber,Mike,New candidate,2026-11-22,', // 8 days: stuck
  ].join('\n');
  const { report } = doRun(csv);
  assert.deepEqual(names(find(report, 'mike').stuck), ['B Two', 'D Four']);
});

test('every status has the reason and action from the definition', () => {
  const rows = [
    ['Assessment Completed', 'Review the score and call the candidate'],
    ['Interview Requested', 'Send a reminder or call to book a time'],
    ['Interview Scheduled', 'Record the result, or reschedule'],
    ['Send Assessment', 'Send it, or nudge the candidate to finish'],
    ['New candidate', 'Review it, then move it forward or reject'],
    ['Offer Sent', 'Follow up on the offer'],
  ];
  const csv = [HEAD, ...rows.map(([s], i) => `P${i},p${i}@x.com,Plumber,Mike,${s},2026-01-01,`)].join('\n');
  const { report } = doRun(csv);
  const m = find(report, 'mike');
  assert.equal(m.stuck.length, 6);
  for (const [status, action] of rows) assert.equal(m.stuck.find((a) => a.status === status).action, action);
});

test('finished statuses are never stuck', () => {
  const csv = [HEAD, 'A,a@x.com,Plumber,Mike,Rejected,2020-01-01,', 'B,b@x.com,Plumber,Mike,Hired,2020-01-01,', 'C,c@x.com,Plumber,Mike,Withdrawn,2020-01-01,'].join('\n');
  const { report } = doRun(csv);
  assert.equal(report.ledger.final, 3);
  assert.equal(report.ledger.stuck, 0);
});

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------
test('dates: every format in the sample is read', () => {
  assert.equal(parseDate('2026-11-10').iso, '2026-11-10');
  assert.equal(parseDate('12 Nov 2026').iso, '2026-11-12');
  assert.equal(parseDate('Nov 12, 2026').iso, '2026-11-12');
  assert.equal(parseDate('12-Nov-2026').iso, '2026-11-12');
  assert.equal(parseDate('11/18/2026').iso, '2026-11-18');
  assert.equal(parseDate('2026-11-10T09:30:00Z').iso, '2026-11-10');
  assert.equal(parseDate('45658').iso, '2025-01-01'); // Excel day number (45658 = 1 Jan 2025)
  assert.equal(parseDate('45992').iso, '2025-12-01'); // 334 days later
});

test('dates: slash dates are always US month/day/year; anything else is reported, never reinterpreted', () => {
  assert.equal(parseDate('11/12/2026').iso, '2026-11-12'); // 12 November
  assert.equal(parseDate('03/04/2026').iso, '2026-03-04'); // 4 March, not 3 April
  assert.equal(parseDate('11/12/26').iso, '2026-11-12'); // two-digit year
  assert.equal(parseDate('11-20-2026').iso, '2026-11-20');
  assert.equal(parseDate('25/11/2026').error, true); // there is no month 25: not turned into 25 November
  assert.equal(parseDate('31/12/2026').error, true);
  assert.equal(parseDate('12.11.2026').error, true); // dots are not US style
  // the same answer whatever else is in the file
  const withProof = doRun([HEAD, 'A,a@x.com,Plumber,Mike,New candidate,03/04/2026,', 'B,b@x.com,Plumber,Mike,New candidate,25/11/2026,'].join('\n'));
  assert.equal(withProof.prepared.apps.find((a) => a.name === 'A').iso, '2026-03-04');
  const bad = withProof.prepared.warnings.find((w) => w.code === 'bad_date');
  assert.ok(bad.items[0].text.includes('looks like day/month/year, but dates are read as month/day/year'));
  assert.ok(!withProof.prepared.warnings.some((w) => w.code === 'ambiguous_dates' || w.code === 'date_conflict'), 'no guessing warnings any more');
});

test('dates: impossible and odd values are reported, not guessed', () => {
  assert.equal(parseDate('31 Feb 2026').error, true);
  assert.equal(parseDate('2026-13-01').error, true);
  assert.equal(parseDate('soon').error, true);
  const { prepared, report } = doRun([HEAD, 'A,a@x.com,Plumber,Mike,New candidate,yesterday,'].join('\n'));
  assert.ok(prepared.warnings.some((w) => w.code === 'bad_date'));
  const a = find(report, 'mike').cantTell[0];
  assert.match(a.problem, /yesterday/);
});

// ---------------------------------------------------------------------------
// Missing and blank fields
// ---------------------------------------------------------------------------
test('blank hiring manager goes to Unassigned; blank date and unknown status go to "can\'t tell"', () => {
  const csv = [
    HEAD,
    'A,a@x.com,Electrician,,New candidate,2026-11-01,',
    'B,b@x.com,Plumber,Mike,New candidate,,',
    'C,c@x.com,Plumber,Mike,Pending Review,2026-11-01,',
    'D,d@x.com,Plumber,Mike,New candidate,2026-12-25,', // after the report date
  ].join('\n');
  const { prepared, report } = doRun(csv);
  assert.equal(find(report, UNASSIGNED_KEY).stuck.length, 1);
  const m = find(report, 'mike');
  assert.equal(m.cantTell.length, 3);
  assert.match(m.cantTell.find((a) => a.name === 'B').problem, /No status date/);
  assert.match(m.cantTell.find((a) => a.name === 'C').problem, /Pending Review/);
  const future = m.cantTell.find((a) => a.name === 'D');
  assert.equal(future.problem, 'Status date (25 Dec 2026) is 25 days in the future');
  assert.equal(future.action, 'Check the status date');
  assert.ok(!/as of|Discovered|report date/i.test(future.problem + ' ' + future.action), 'no mention of the as-of date or Discovered');
  // singular
  const one = doRun([HEAD, 'E,e@x.com,Plumber,Mike,New candidate,2026-12-01,'].join('\n')).report;
  assert.equal(find(one, 'mike').cantTell[0].problem, 'Status date (1 Dec 2026) is 1 day in the future');
  assert.equal(report.ledger.balanced, true);
  for (const code of ['no_manager', 'no_date', 'unknown_status']) assert.ok(prepared.warnings.some((w) => w.code === code), code);
});

test('placeholder text such as N/A counts as blank', () => {
  const { report } = doRun([HEAD, 'A,a@x.com,Plumber,N/A,New candidate,n/a,'].join('\n'));
  assert.equal(find(report, UNASSIGNED_KEY).cantTell.length, 1);
});

test('manager names spelled differently are one manager', () => {
  const csv = [HEAD, 'A,a@x.com,Plumber,Dana Wu,New candidate,2026-11-01,', 'B,b@x.com,Plumber,dana  wu ,New candidate,2026-11-01,'].join('\n');
  const { prepared, report } = doRun(csv);
  assert.equal(report.managers.length, 1);
  assert.equal(report.managers[0].stuck.length, 2);
  assert.ok(prepared.warnings.some((w) => w.code === 'manager_variants'));
});

// ---------------------------------------------------------------------------
// Duplicates
// ---------------------------------------------------------------------------
test('duplicates: identical rows merge; conflicting rows keep the latest and warn; two jobs stay separate', () => {
  const csv = [
    HEAD,
    'Hana,h@x.com,HVAC,Mike,Send Assessment,2026-11-12,',
    'Hana,h@x.com,HVAC,Mike,Send Assessment,12 Nov 2026,', // same, different date format
    'Tara,t@x.com,HVAC,Mike,Offer Sent,2026-11-24,',
    'Tara,t@x.com,HVAC,Mike,New candidate,2026-11-30,', // later but earlier stage
    'Lena,l@x.com,HVAC,Mike,New candidate,2026-11-01,',
    'Lena,l@x.com,Plumber,Mike,New candidate,2026-11-01,', // same person, other job
  ].join('\n');
  const { prepared, report } = doRun(csv);
  assert.equal(report.ledger.rowsIn, 6);
  assert.equal(report.ledger.mergedAway, 2);
  assert.equal(report.ledger.balanced, true);
  const exact = prepared.merged.filter((m) => m.identical);
  assert.equal(exact.length, 1);
  const tara = prepared.apps.find((a) => a.name === 'Tara');
  assert.equal(tara.statusRaw, 'New candidate');
  assert.match(tara.notes[0], /Row 4 also lists/);
  const lenas = prepared.apps.filter((a) => a.name === 'Lena');
  assert.equal(lenas.length, 2);
  assert.deepEqual(lenas[0].alsoApplied, ['Plumber']);
});

test('duplicates: on a date tie the furthest-along status wins', () => {
  const csv = [HEAD, 'A,a@x.com,HVAC,Mike,New candidate,2026-11-01,', 'A,a@x.com,HVAC,Mike,Offer Sent,2026-11-01,'].join('\n');
  const { prepared } = doRun(csv);
  assert.equal(prepared.apps.length, 1);
  assert.equal(prepared.apps[0].statusRaw, 'Offer Sent');
});

test('duplicates: no email falls back to name + job', () => {
  const csv = [HEAD, 'Sam Lee,,HVAC,Mike,New candidate,2026-11-01,', 'sam  lee,,HVAC,Mike,New candidate,2026-11-01,'].join('\n');
  const { prepared } = doRun(csv);
  assert.equal(prepared.apps.length, 1);
});

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------
test('columns in another order, other capitals, plus an unknown column', () => {
  const csv = ['status date,SOURCE,hiring manager,job title,Candidate NAME,status,email', '2026-11-01,LinkedIn,Mike,Plumber,Zed Zee,New candidate,z@x.com'].join('\n');
  const { prepared, report } = doRun(csv);
  assert.equal(find(report, 'mike').stuck[0].name, 'Zed Zee');
  assert.deepEqual(prepared.meta.unknownColumns, ['SOURCE']);
  assert.ok(prepared.warnings.some((w) => w.code === 'unknown_columns'));
});

test('a missing required column stops with a message that names it', () => {
  const csv = ['Candidate Name,Job Title,Status,Status Date', 'A,Plumber,New candidate,2026-11-01'].join('\n');
  assert.throws(() => doRun(csv), (e) => e instanceof UserError && /Hiring Manager/.test(e.message));
});

test('the optional columns can be missing', () => {
  const csv = ['Candidate Name,Job Title,Hiring Manager,Status,Status Date', 'A,Plumber,Mike,New candidate,2026-11-01'].join('\n');
  const { report } = doRun(csv);
  assert.equal(report.ledger.stuck, 1);
});

// ---------------------------------------------------------------------------
// Bad files
// ---------------------------------------------------------------------------
test('empty, header-only and whitespace-only files give plain messages', () => {
  assert.throws(() => prepareBytes(new Uint8Array(0)), (e) => e instanceof UserError && e.code === 'empty');
  assert.throws(() => doRun('   \n\n  \n'), (e) => e instanceof UserError && e.code === 'empty');
  assert.throws(() => doRun(HEAD + '\n'), (e) => e instanceof UserError && e.code === 'no_rows');
});

test('an Excel, PDF or binary file is refused with advice', () => {
  const xlsx = new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]);
  assert.throws(() => prepareBytes(xlsx), (e) => e.code === 'excel' && /Save As/.test(e.message));
  assert.throws(() => prepareBytes(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1])), (e) => e.code === 'excel');
  assert.throws(() => prepareBytes(enc('%PDF-1.4 stuff')), (e) => e.code === 'pdf');
  assert.throws(() => prepareBytes(new Uint8Array([65, 66, 0, 67, 68])), (e) => e.code === 'binary');
});

// ---------------------------------------------------------------------------
// File formats
// ---------------------------------------------------------------------------
test('semicolon and tab separated files, "sep=;" line, BOM, quotes and line breaks in cells', () => {
  const rowsSemi = [HEAD.replaceAll(',', ';'), 'A;a@x.com;Plumber;Mike;New candidate;2026-11-01;'].join('\r\n');
  assert.equal(doRun(rowsSemi).prepared.meta.delimiter, ';');
  assert.equal(doRun('sep=;\r\n' + rowsSemi).report.ledger.stuck, 1);
  const tabs = [HEAD.replaceAll(',', '\t'), 'A\ta@x.com\tPlumber\tMike\tNew candidate\t2026-11-01\t'].join('\n');
  assert.equal(doRun(tabs).prepared.meta.delimiter, '\t');

  const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...enc([HEAD, 'A,a@x.com,Plumber,Mike,New candidate,2026-11-01,'].join('\n'))]);
  assert.equal(run(bom, { asOf: '2026-11-30' }).report.ledger.stuck, 1);

  const quoted = [HEAD, '"Lee, Anna",a@x.com,"Plumber ""Lead""","Mike\nTorres",New candidate,2026-11-01,'].join('\n');
  const q = doRun(quoted).prepared.apps[0];
  assert.equal(q.name, 'Lee, Anna');
  assert.equal(q.job, 'Plumber "Lead"');
  assert.equal(q.managerName, 'Mike Torres'); // line break cleaned to a space
});

test('Windows-1252 text (old Excel exports) is read, and UTF-16 too', () => {
  const win = new Uint8Array([...enc(HEAD + '\nJos'), 0xe9, ...enc(',j@x.com,Plumber,Mike,New candidate,2026-11-01,')]);
  const r = run(win, { asOf: '2026-11-30' });
  assert.equal(r.prepared.apps[0].name, 'José');
  assert.equal(r.prepared.meta.encoding, 'Windows-1252');

  const text = [HEAD, 'A,a@x.com,Plumber,Mike,New candidate,2026-11-01,'].join('\n');
  const u16 = new Uint8Array(2 + text.length * 2);
  u16[0] = 0xff;
  u16[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    u16[2 + i * 2] = text.charCodeAt(i);
  }
  assert.equal(run(u16, { asOf: '2026-11-30' }).report.ledger.stuck, 1);
});

test('rows shorter or longer than the heading do not crash', () => {
  const csv = [HEAD, 'A,a@x.com,Plumber', 'B,b@x.com,Plumber,Mike,New candidate,2026-11-01,,extra,cells'].join('\n');
  const { prepared, report } = doRun(csv);
  assert.equal(report.ledger.rowsIn, 2);
  assert.equal(report.ledger.balanced, true);
  assert.ok(prepared.warnings.some((w) => w.code === 'wide_row'));
});

// ---------------------------------------------------------------------------
// Size
// ---------------------------------------------------------------------------
function bigCsv(n) {
  const statuses = ['New candidate', 'Send Assessment', 'Assessment Completed', 'Interview Requested', 'Interview Scheduled', 'Offer Sent', 'Rejected'];
  const mgrs = ['Dana Wu', 'Mike Torres', '', 'Sam Ortiz'];
  const out = [HEAD];
  for (let i = 0; i < n; i++) {
    const day = String((i % 28) + 1).padStart(2, '0');
    const date = i % 3 === 0 ? `2026-11-${day}` : i % 3 === 1 ? `${+day} Nov 2026` : `11/${day}/2026`;
    out.push(`Person ${i},p${i % (n - 50)}@example.com,Job ${i % 9},${mgrs[i % 4]},${statuses[i % 7]},${i % 97 === 0 ? '' : date},${60 + (i % 40)}`);
  }
  return out.join('\n');
}

test('10,000 rows (and 100,000) finish quickly and still add up', () => {
  for (const [n, limitMs] of [[10000, 3000], [100000, 20000]]) {
    const bytes = enc(bigCsv(n));
    const t0 = Date.now();
    const { report } = run(bytes, { asOf: '2026-11-30' });
    const ms = Date.now() - t0;
    assert.equal(report.ledger.rowsIn, n);
    assert.equal(report.ledger.balanced, true);
    assert.ok(ms < limitMs, `${n} rows took ${ms} ms`);
    console.log(`    ${n} rows: ${ms} ms, ${report.ledger.stuck} stuck`);
  }
});

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
test('CSV output: opens cleanly in Excel and cannot run formulas', () => {
  assert.equal(safeCell('=HYPERLINK("x")'), '\'=HYPERLINK("x")');
  assert.equal(safeCell('+1'), "'+1");
  assert.equal(safeCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(safeCell('Ana'), 'Ana');
  const csv = [HEAD, '=cmd|calc,a@x.com,Plumber,Mike,New candidate,2026-11-01,'].join('\n');
  const { report } = doRun(csv);
  const out = managerCsv(find(report, 'mike'));
  assert.ok(out.startsWith('﻿'));
  assert.ok(out.includes("'=cmd|calc"));
  assert.ok(allManagersCsv(report).includes('Stuck'));
});

test('HTML output escapes anything that could be markup', () => {
  const csv = [HEAD, '<script>alert(1)</script>,a@x.com,Plumber,Mike,New candidate,2026-11-01,'].join('\n');
  const { report } = doRun(csv);
  const html = managerEmailHtml(find(report, 'mike'), report);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('email: subject, short body and a link that stays under the length limit', () => {
  const { report } = run(enc(bigCsv(2000)), { asOf: '2026-11-30' });
  const g = report.managers.find((m) => m.stuck.length > 50);
  const body = emailBodyText(g, report);
  const url = mailtoUrl('dana@example.com', emailSubject(g, report), body);
  assert.ok(url.length < 2000, 'link length ' + url.length);
  assert.match(body, /and \d+ more/);
  assert.ok(url.startsWith('mailto:dana@example.com?subject='));
});

test('settings: bad entries are dropped and bad files are explained', () => {
  const s = sanitizeSettings({ urgency: { plumber: 'URGENT', hvac: 'very' }, emails: { dana: 'dana@x.com', mike: 'nope' } });
  assert.deepEqual(s.urgency, { plumber: 'urgent' });
  assert.deepEqual(s.emails, { dana: 'dana@x.com' });
  assert.equal(isValidEmail('a b@x.com'), false);
  assert.throws(() => importSettingsText('not json'), (e) => e instanceof UserError);
  assert.throws(() => importSettingsText('{"hello":1}'), (e) => e instanceof UserError);
});
