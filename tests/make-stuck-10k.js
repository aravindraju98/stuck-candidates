// A made-up export with EXACTLY 10,000 stuck candidates (plus ordinary extra rows), for the end-to-end test.
//   node tests/make-stuck-10k.js     (or: npm run make-stuck-10k)
// Writes datasets/stuck-10k/ten-thousand-stuck.csv and ten-thousand-stuck.expected.json.
// The expected numbers are counted while the rows are made (from the limits below), NOT by the tool, and the
// script then checks that the tool agrees. Counted up to 30 Nov 2026 with every job on Standard.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { prepareBytes, evaluate } from '../src/core/pipeline.js';

export const AS_OF = '2026-11-30';
export const STUCK_TARGET = 10000;
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'datasets', 'stuck-10k');

// ---- the Standard limits, copied from the definition (independent of src/core/rules.js) ----
const LIMIT = { 'New candidate': 7, 'Send Assessment': 7, 'Assessment Completed': 2, 'Interview Requested': 3, 'Interview Scheduled': 7, 'Offer Sent': 7 };
const OPEN = Object.keys(LIMIT);
const OPEN_WEIGHTS = ['New candidate', 'New candidate', 'Send Assessment', 'Send Assessment', 'Assessment Completed', 'Assessment Completed', 'Assessment Completed', 'Interview Requested', 'Interview Requested', 'Interview Scheduled', 'Interview Scheduled', 'Offer Sent'];

let seed = 1130;
const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];

const FIRST = ['Noah', 'Priya', 'Luis', 'Maya', 'Owen', 'Tess', 'Ian', 'Zara', 'Hugo', 'Elena', 'Ravi', 'Sofia', 'Theo', 'Amara', 'Bruno', 'Nina', 'Kofi', 'Lila', 'Jonas', 'Mei', 'Dario', 'Ada', 'Felix', 'Greta', 'Omar', 'Hana', 'Pablo', 'Yuki', 'Ines', 'Dmitri', 'Chloe', 'Tariq', 'Anika', 'Marco', 'Leah', 'Sven', 'Rosa', 'Idris', 'Mila', 'Jamal'];
const LAST = ['Baker', 'Shah', 'Ortega', 'Chen', 'Price', 'Romero', 'Foster', 'Quinn', 'Park', 'Vega', 'Menon', 'Lind', 'Walsh', 'Okoye', 'Silva', 'Frost', 'Mensah', 'Hart', 'Weber', 'Tanaka', 'Costa', 'Pierce', 'Grant', 'Novak', 'Haddad', 'Sato', 'Moreno', 'Kruger', 'Bianchi', 'Petrov', 'Dubois', 'Rahman', 'Lopez', 'Fischer', 'Adeyemi', 'Nilsson'];

// eight managers with two jobs each, plus electricians nobody owns
const MANAGERS = [
  ['Jordan Reyes', ['Plumber', 'HVAC Technician'], 18],
  ['Casey Nguyen', ['Office Assistant', 'Customer Service Rep'], 16],
  ['Morgan Ellis', ['Painter', 'Roofer'], 14],
  ['Avery Brooks', ['Carpenter', 'Estimator'], 12],
  ['Riley Patel', ['Landscaper', 'Pest Technician'], 10],
  ['Sam Ortiz', ['Dispatcher', 'Warehouse Associate'], 8],
  ['Priya Rao', ['Appliance Repair Tech', 'Locksmith'], 6],
  ['Lee Chen', ['Tile Installer', 'Flooring Installer'], 4],
  ['', ['Electrician'], 12], // no hiring manager
];
const TOTAL_WEIGHT = MANAGERS.reduce((n, m) => n + m[2], 0);
const pickManager = () => {
  let r = rnd() * TOTAL_WEIGHT;
  for (const m of MANAGERS) {
    r -= m[2];
    if (r <= 0) return m;
  }
  return MANAGERS[0];
};

// ---- people, with unique emails (two different people can share a name) ----
const used = new Map();
function newPerson() {
  const first = pick(FIRST);
  const last = pick(LAST);
  const key = `${first}.${last}`.toLowerCase();
  const n = used.get(key) || 0;
  used.set(key, n + 1);
  return { name: `${first} ${last}`, email: `${key}${n ? n : ''}@example.com` };
}

// ---- dates ----
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');
const dateAgo = (ago) => new Date(Date.UTC(2026, 10, 30) - ago * 86400000);
const FORMATS = [
  (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`, // 2026-11-20
  (d) => `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${d.getUTCFullYear()}`, // 11/20/2026 (US)
  (d) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`, // 20 Nov 2026
];
const fmtDate = (ago, k = int(0, 2)) => FORMATS[k](dateAgo(ago));
const q = (v) => (/[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v);

// ---- rows, and the answer counted as we go ----
const rows = [];
const expected = { asOf: AS_OF, perManager: {}, totals: { rowsIn: 0, stuck: 0, ok: 0, final: 0, cantTell: 0, mergedAway: 0 } };
const mgrKey = (name) => (name === '' ? '__unassigned__' : name.toLowerCase());
const bucket = (name) => (expected.perManager[mgrKey(name)] ||= { name: name || 'Unassigned (no hiring manager)', stuck: 0, ok: 0, final: 0, cantTell: 0 });
const line = (a, status, date) => [q(a.name), a.email, a.job, a.manager, status, date, a.score].join(',');
const stuckApps = [];

function app() {
  const [manager, jobs] = pickManager();
  return { ...newPerson(), manager, job: pick(jobs), score: String(int(55, 98)) };
}

// 10,000 stuck: always MORE than the limit
for (let i = 0; i < STUCK_TARGET; i++) {
  const a = app();
  const status = pick(OPEN_WEIGHTS);
  const ago = LIMIT[status] + 1 + int(0, 34);
  stuckApps.push({ a, status, ago });
  rows.push(line(a, status, fmtDate(ago)));
  bucket(a.manager).stuck++;
  expected.totals.stuck++;
}
// 600 on track: at or under the limit (some made today, so the newest date in the file is 30 Nov)
for (let i = 0; i < 600; i++) {
  const a = app();
  const status = pick(OPEN);
  const ago = i < 20 ? 0 : int(0, LIMIT[status]);
  rows.push(line(a, status, fmtDate(ago)));
  bucket(a.manager).ok++;
  expected.totals.ok++;
}
// 400 finished
for (let i = 0; i < 400; i++) {
  const a = app();
  rows.push(line(a, pick(['Rejected', 'Hired', 'Withdrawn']), fmtDate(int(0, 60))));
  bucket(a.manager).final++;
  expected.totals.final++;
}
// 250 the tool cannot judge: no date, unreadable date, or an unknown status
for (let i = 0; i < 250; i++) {
  const a = app();
  const kind = i % 5;
  if (kind < 2) rows.push(line(a, pick(OPEN), ''));
  else if (kind < 4) rows.push(line(a, pick(OPEN), pick(['tbc', 'soon', 'n/a?', '31 Feb 2026'])));
  else rows.push(line(a, pick(['Phone screen', 'On hold', 'Pending review']), fmtDate(int(5, 30))));
  bucket(a.manager).cantTell++;
  expected.totals.cantTell++;
}
// 500 identical duplicates of stuck rows (date written another way): merged, so the stuck count does not change
for (let i = 0; i < 500; i++) {
  const s = pick(stuckApps);
  rows.push(line(s.a, s.status, fmtDate(s.ago)));
  expected.totals.mergedAway++;
}
// 200 OLDER conflicting rows for the same person and job: the newer, stuck row is kept
for (let i = 0; i < 200; i++) {
  const s = pick(stuckApps);
  rows.push(line(s.a, pick(OPEN.filter((x) => x !== s.status)), fmtDate(s.ago + int(3, 9))));
  expected.totals.mergedAway++;
}
// the same 500 + 200 rows can hit one application twice; count only what the file really holds below
expected.totals.rowsIn = rows.length;

// shuffle so the file is not grouped by manager
for (let i = rows.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [rows[i], rows[j]] = [rows[j], rows[i]];
}

const csv = ['Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score', ...rows].join('\n') + '\n';

// ---- the tool must agree with the answer counted above ----
const prepared = prepareBytes(new TextEncoder().encode(csv));
const report = evaluate(prepared, { asOf: AS_OF, urgency: {} });
const L = report.ledger;
const problems = [];
const same = (what, a, b) => a !== b && problems.push(`${what}: counted ${a} while making the file, tool says ${b}`);
same('rows in', expected.totals.rowsIn, L.rowsIn);
same('stuck', expected.totals.stuck, L.stuck);
same('on track', expected.totals.ok, L.ok);
same('finished', expected.totals.final, L.final);
same('could not check', expected.totals.cantTell, L.cantTell);
same('merged duplicates', expected.totals.mergedAway, L.mergedAway);
for (const g of report.managers) {
  const e = expected.perManager[g.key];
  same(`${g.name} stuck`, e ? e.stuck : 0, g.stuck.length);
  same(`${g.name} could not check`, e ? e.cantTell : 0, g.cantTell.length);
}
if (!L.balanced) problems.push('the tool says the rows do not add up');
if (problems.length) throw new Error('The generated file and the tool disagree:\n' + problems.join('\n'));

mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'ten-thousand-stuck.csv'), csv);
writeFileSync(join(dir, 'ten-thousand-stuck.expected.json'), JSON.stringify(expected, null, 2) + '\n');
console.log(`Wrote ${expected.totals.rowsIn} rows to datasets/stuck-10k/ten-thousand-stuck.csv`);
console.log(`  stuck ${L.stuck}, on track ${L.ok}, finished ${L.final}, could not check ${L.cantTell}, merged duplicates ${L.mergedAway}`);
for (const g of report.managers) console.log(`  ${g.name.padEnd(34)} ${String(g.stuck.length).padStart(5)} stuck`);
