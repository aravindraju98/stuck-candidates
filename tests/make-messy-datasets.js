// Writes seven realistic, MESSY applicant exports (all made up) to datasets/ so you can try the tool on them.
//   node tests/make-messy-datasets.js            (or: npm run make-datasets)
// The files are the same every time. They are not stored in git (*.csv is ignored); this script is.
// Try them at 30 Nov 2026 ("Count days up to") so the days make sense.
import { mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { makeMessyCsv } from './messy-data.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'datasets');
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) if (/^\d\d-.*\.csv$/.test(f) || f === 'README.txt') rmSync(join(dir, f));

// ---------------------------------------------------------------- helpers
let seed = 20261130;
const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const pick = (a) => a[Math.floor(rnd() * a.length)];
const chance = (p) => rnd() < p;
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

const FIRST = ['Noah', 'Priya', 'Luis', 'Maya', 'Owen', 'Tess', 'Ian', 'Zara', 'Hugo', 'Elena', 'Ravi', 'Sofia', 'Theo', 'Amara', 'Bruno', 'Nina', 'Kofi', 'Lila', 'Jonas', 'Mei', 'Dario', 'Ada', 'Felix', 'Greta', 'Omar', 'Hana', 'Pablo', 'Yuki', 'Ines', 'Dmitri', 'Chloe', 'Tariq', 'Anika', 'Marco', 'Leah', 'Sven', 'Rosa', 'Idris', 'Mila', 'Jamal'];
const LAST = ['Baker', 'Shah', 'Ortega', 'Chen', 'Price', 'Romero', 'Foster', 'Quinn', 'Park', 'Vega', 'Menon', 'Lind', 'Walsh', 'Okoye', 'Silva', 'Frost', 'Mensah', 'Hart', 'Weber', 'Tanaka', 'Costa', 'Pierce', 'Grant', 'Novak', 'Haddad', 'Sato', 'Moreno', 'Kruger', 'Bianchi', 'Petrov', 'Dubois', 'Rahman', 'Lopez', 'Fischer', 'Adeyemi', 'Nilsson'];
const JOBS = {
  'Jordan Reyes': ['Plumber', 'HVAC Technician'],
  'Casey Nguyen': ['Office Assistant', 'Customer Service Rep'],
  '': ['Electrician'], // nobody owns Electrician, as in the real sample
};
const OPEN = ['New candidate', 'Send Assessment', 'Assessment Completed', 'Interview Requested', 'Interview Scheduled', 'Offer Sent'];
const ALL = [...OPEN, 'Rejected', 'Hired'];

const asciiOf = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const people = [];
for (const f of FIRST) for (const l of LAST) people.push({ first: f, last: l });
for (let i = people.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [people[i], people[j]] = [people[j], people[i]];
}
let nextPerson = 0;
function newPerson() {
  const p = people[nextPerson++];
  return { name: `${p.first} ${p.last}`, email: `${asciiOf(p.first)}.${asciiOf(p.last)}@example.com` };
}
function newApp(p = newPerson()) {
  const manager = pick(Object.keys(JOBS));
  const job = pick(JOBS[manager]);
  return { ...p, job, manager, status: pick(ALL.concat(OPEN, OPEN)), ago: chance(0.15) ? int(15, 35) : int(0, 14), score: String(int(55, 98)) };
}

// dates: `ago` days before 30 Nov 2026
const ASOF = Date.UTC(2026, 10, 30);
const when = (ago) => new Date(ASOF - ago * 86400000);
const p2 = (n) => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULLMON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmt = {
  iso: (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`,
  isoTime: (d) => `${fmt.iso(d)} ${p2(int(7, 18))}:${p2(int(0, 59))}`,
  isoSlash: (d) => `${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}`,
  mdy: (d) => `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${d.getUTCFullYear()}`,
  dmy: (d) => `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`,
  dMonY: (d) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
  monDY: (d) => `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`,
  dashed: (d) => `${p2(d.getUTCDate())}-${MON[d.getUTCMonth()]}-${d.getUTCFullYear()}`,
  long: (d) => `${d.getUTCDate()} ${FULLMON[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
  serial: (d) => String(Math.round(d.getTime() / 86400000) + 25569), // Excel day number
};
const q = (v) => (/[",\n;]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v);
const write = (name, content) => writeFileSync(join(dir, name), content);

// ---------------------------------------------------------------- 1. European Excel export
// Semicolons, Windows-1252 accents, US month/day/year dates, decimal commas, extra columns.
{
  const accents = { Jose: 'José', Zoe: 'Zoë', Soren: 'Søren', Nunez: 'Núñez', Muller: 'Müller', Francois: 'François', Angstrom: 'Ångström', Strasse: 'Straße' };
  const header = 'Candidate Name;Email;Job Title;Hiring Manager;Status;Status Date;Assessment Score;Source;Notes';
  const rows = [header];
  const specials = ['José Núñez', 'Zoë Müller', 'Søren Ångström', 'François Straße', 'Chloé Bœuf'.replace('œ', 'oe')];
  for (let i = 0; i < 64; i++) {
    const a = newApp();
    if (i < specials.length) {
      a.name = specials[i];
      a.email = asciiOf(a.name).replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/\s+/g, '.') + '@example.com';
    }
    const d = when(a.ago);
    const date = chance(0.04) ? '' : fmt.mdy(d); // 11/25/2026: US style, as Discovered writes it
    const score = chance(0.7) ? `${a.score},${chance(0.3) ? int(0, 9) : 0}` : ''; // 78,5
    const note = chance(0.15) ? q(pick(['Call after 5pm', 'Wants "weekend shifts" only', 'Referred by staff; strong', 'Left voicemail'])) : '';
    rows.push([q(a.name), a.email, a.job, a.manager, a.status, date, score, pick(['LinkedIn', 'Indeed', 'Referral', '']), note].join(';'));
  }
  rows.push(rows[5], rows[17]); // two identical rows pasted twice
  // Windows-1252: turn each accented character into its single byte
  const reverse = new Map();
  const dec = new TextDecoder('windows-1252');
  for (let b = 0x80; b <= 0xff; b++) reverse.set(dec.decode(new Uint8Array([b])), b);
  const text = rows.join('\r\n') + '\r\n';
  const bytes = [];
  for (const ch of text) bytes.push(ch.charCodeAt(0) < 128 ? ch.charCodeAt(0) : reverse.get(ch) ?? 63);
  write('01-european-excel-export.csv', Buffer.from(bytes));
  void accents;
}

// ---------------------------------------------------------------- 2. copy-paste chaos
// Reordered renamed headings, every status and manager spelled several ways, placeholders, stray spaces.
{
  const header = 'status,STATUS DATE,candidate name,E-mail,position,Hiring Manager Name,score,referrer';
  const statusVariants = (s) => pick([s, s, s.toLowerCase(), s.toUpperCase(), s.replace(' ', '  '), ` ${s} `, s.replace('New candidate', 'Applied')]);
  const mgrVariants = (m) => (m === '' ? pick(['', 'N/A', 'none', 'TBD', '-', 'Unassigned']) : pick([m, m, m, m.toLowerCase(), m.toUpperCase(), m.replace(' ', '  '), ` ${m} `]));
  const rows = [header];
  for (let i = 0; i < 90; i++) {
    const a = newApp();
    const d = when(a.ago);
    const date = chance(0.06) ? pick(['', 'n/a', 'TBC', 'unknown']) : pick([fmt.iso, fmt.dMonY, fmt.monDY, fmt.mdy, fmt.isoSlash, fmt.dashed, fmt.long])(d);
    const status = chance(0.06) ? pick(['Phone screen', 'On hold', 'Pending review', 'Waiting on references', '']) : statusVariants(a.status);
    const email = chance(0.08) ? pick(['', 'none', 'n/a']) : a.email;
    rows.push([q(status), q(date), q(chance(0.1) ? `  ${a.name}  ` : a.name), email, a.job, q(mgrVariants(a.manager)), chance(0.4) ? '' : a.score, pick(['', 'Dana', 'front desk', 'job fair'])].join(','));
  }
  rows.push(['Interview Requested', fmt.iso(when(9)), 'Test Person', 'test.person@example.com', 'Plumber', 'Reyes, Jordan', '', ''].join(',').replace('Reyes, Jordan', '"Reyes, Jordan"')); // "Last, First" is a different spelling the tool cannot match
  for (let i = 0; i < 6; i++) rows.push(rows[int(1, rows.length - 1)]); // pasted twice
  write('02-copy-paste-chaos.csv', rows.join('\n') + '\n');
}

// ---------------------------------------------------------------- 3. duplicates and multi-job
{
  const header = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score';
  const rows = [header];
  const add = (a, status = a.status, ago = a.ago, email = a.email) => rows.push([q(a.name), email, a.job, a.manager, status, fmt.iso(when(ago)), a.score].join(','));
  const apps = [];
  for (let i = 0; i < 24; i++) apps.push(newApp());
  for (const a of apps) add(a);
  // five people apply to a second and a third job
  for (const a of apps.slice(0, 5)) {
    for (let k = 0; k < 2; k++) {
      const other = newApp({ name: a.name, email: a.email });
      add(other);
    }
  }
  // identical duplicates
  for (const a of apps.slice(5, 13)) add(a);
  // conflicting duplicates for the SAME job: later date but earlier stage, same date different stage, one with no date
  add(apps[13], 'New candidate', Math.max(0, apps[13].ago - 5));
  add(apps[14], 'Offer Sent', apps[14].ago);
  rows.push([q(apps[15].name), apps[15].email, apps[15].job, apps[15].manager, apps[15].status, '', apps[15].score].join(','));
  add(apps[16], 'Rejected', apps[16].ago + 3);
  // duplicates with the email typed in capitals, or missing (falls back to name + job)
  add(apps[17], apps[17].status, apps[17].ago, apps[17].email.toUpperCase());
  add(apps[18], apps[18].status, apps[18].ago, '');
  add(apps[18], apps[18].status, apps[18].ago, '');
  // same name, different person (different email)
  add({ ...apps[19], email: 'another.' + apps[19].email }, 'New candidate', 20);
  // duplicate that moved to another manager
  rows.push([q(apps[20].name), apps[20].email, apps[20].job, pick(['Jordan Reyes', 'Casey Nguyen']), apps[20].status, fmt.iso(when(apps[20].ago)), apps[20].score].join(','));
  write('03-duplicates-and-multi-job.csv', rows.join('\n') + '\n');
}

// ---------------------------------------------------------------- 4. date disasters
{
  const header = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score';
  const d = when(12);
  const oddDates = [
    fmt.iso(d), fmt.isoTime(d), fmt.isoSlash(d), fmt.mdy(d), fmt.dmy(d), fmt.dMonY(d), fmt.monDY(d), fmt.dashed(d), fmt.long(d), fmt.serial(d),
    '11/12/26', '12.11.2026', `${fmt.iso(d)}T09:30:00Z`, '  ' + fmt.iso(d) + '  ', '"' + fmt.monDY(d) + '"',
    '2026-12-25', '2027-01-15', '2062-11-10', '1985-01-01', '30 Feb 2026', '2026-13-01', '0000-00-00', '31/04/2026',
    'yesterday', 'last Tuesday', 'sometime in Nov', 'Q4', 'N/A', 'tbc', '', '   ', '#REF!', '########', '-', '??',
  ];
  const rows = [header];
  oddDates.forEach((date, i) => {
    const a = newApp();
    a.status = OPEN[i % OPEN.length];
    rows.push([q(a.name), a.email, a.job, a.manager, a.status, date.includes(',') && !date.startsWith('"') ? `"${date}"` : date, a.score].join(','));
  });
  // day/month dates (25/11/2026 cannot be month/day, so it is reported) next to US dates that are simply read
  for (const date of ['25/11/2026', '11/25/2026', '03/04/2026', '05/06/2026']) {
    const a = newApp();
    rows.push([q(a.name), a.email, a.job, a.manager, 'New candidate', date, a.score].join(','));
  }
  write('04-date-disasters.csv', rows.join('\n') + '\n');
}

// ---------------------------------------------------------------- 5. ten thousand rows
write('05-ten-thousand-rows.csv', makeMessyCsv(10000));

// ---------------------------------------------------------------- 6. broken and hostile
{
  const header = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score,Candidate Name';
  const rows = [header];
  const clean = () => {
    const a = newApp();
    return [q(a.name), a.email, a.job, a.manager, a.status, fmt.iso(when(a.ago)), a.score, ''];
  };
  for (let i = 0; i < 12; i++) rows.push(clean().join(','));
  rows.push(q('=HYPERLINK("http://example.invalid/steal","Click me")') + ',evil1@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,');
  rows.push('+1+1,evil2@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,');
  rows.push('-2+3,evil3@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,');
  rows.push('@SUM(A1:A9),evil4@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,');
  rows.push('<script>alert(1)</script>,html1@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,');
  rows.push('<img src=x onerror=alert(1)>,html2@example.com,Plumber,Casey Nguyen,New candidate,2026-11-01,70,');
  rows.push('"""><b>bold</b>",html3@example.com,Plumber,Casey Nguyen,New candidate,2026-11-01,70,');
  rows.push('Short Row,short@example.com,Plumber'); // too few cells
  rows.push('Long Row,long@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,,,,extra,cells,here');
  rows.push('Name Only');
  rows.push(',,,,,,,'); // a line of only commas
  rows.push('');
  rows.push('   ');
  rows.push('Zero​Width,zero@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,'); // invisible characters
  rows.push(`Very Long Note,long.note@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,"${'blah '.repeat(1500)}"`);
  rows.push('Sam \u{1F600} Smile,smile@example.com,Plumber,Casey Nguyen,Offer Sent,2026-11-01,70,');
  rows.push('"Multi\nLine Name",multi@example.com,Plumber,Casey Nguyen,Offer Sent,2026-11-01,70,');
  rows.push('Unfinished Quote,broken@example.com,Plumber,Jordan Reyes,New candidate,2026-11-01,70,"this note never ends');
  write('06-broken-and-hostile.csv', rows.join('\n'));
}

// ---------------------------------------------------------------- 7. a real Monday (the best one to demo)
// About 150 rows. Mostly fine, with the ordinary mess a real export has.
{
  const header = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score';
  const rows = [header];
  const apps = [];
  for (let i = 0; i < 135; i++) {
    const a = newApp();
    apps.push(a);
    const d = when(a.ago);
    let date = chance(0.55) ? fmt.iso(d) : chance(0.6) ? fmt.dMonY(d) : fmt.mdy(d);
    if (chance(0.03)) date = '';
    const mgr = chance(0.02) ? a.manager.toLowerCase() : a.manager;
    const score = a.status === 'New candidate' || a.status === 'Send Assessment' ? (chance(0.3) ? a.score : '') : a.score;
    rows.push([q(a.name), a.email, a.job, mgr, a.status, date, score].join(','));
  }
  for (const a of apps.slice(10, 18)) rows.push([q(a.name), a.email, a.job, a.manager, a.status, fmt.iso(when(a.ago)), a.score].join(',')); // exported twice
  for (const a of apps.slice(30, 34)) rows.push([q(a.name), a.email, a.job, a.manager, pick(OPEN), fmt.iso(when(Math.max(0, a.ago - 4))), a.score].join(',')); // moved since
  for (const a of apps.slice(50, 56)) {
    const other = newApp({ name: a.name, email: a.email });
    rows.push([q(other.name), other.email, other.job, other.manager, other.status, fmt.iso(when(other.ago)), other.score].join(',')); // applied to a second job
  }
  rows.push('Ghost Candidate,ghost@example.com,Painter,Casey Nguyen,Phone Screen,2026-11-18,70'); // a status the tool does not know
  write('07-a-real-monday.csv', rows.join('\n') + '\n');
}

write(
  'README.txt',
  [
    'Made-up messy exports for trying Stuck Candidates. Set "Count days up to" to 30 Nov 2026.',
    '',
    '01-european-excel-export.csv   Semicolons, Windows-1252 accents, decimal commas, extra columns (dates are US month/day/year)',
    '02-copy-paste-chaos.csv        Renamed and reordered headings, statuses and managers spelled many ways, N/A placeholders',
    '03-duplicates-and-multi-job.csv Identical and conflicting duplicates, people with several jobs, missing emails',
    '04-date-disasters.csv          Every kind of date problem: future dates, words, day/month dates (reported, not guessed), dots',
    '05-ten-thousand-rows.csv       10,000 rows of mixed mess (speed test)',
    '06-broken-and-hostile.csv      Spreadsheet formulas, HTML, ragged rows, invisible characters, an unclosed quote',
    '07-a-real-monday.csv           About 150 rows, mostly fine with ordinary mess: the best one to demo',
    '',
    'Made by: npm run make-datasets',
  ].join('\n') + '\n'
);
console.log('Wrote 7 messy datasets to datasets/');
