// End to end with Playwright: the real page, a real browser, a file with exactly 10,000 stuck candidates.
//   npm run make-stuck-10k && npm run test:e2e
// Takes screenshots into evidence/e2e-10k/ and writes evidence/e2e-10k/RESULTS.md.
// Uses an installed Chrome, Edge or Brave (set BROWSER=path to choose one). Needs: npm i -D playwright-core
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { parseCsv } from '../src/core/csv.js';

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch (e) {
  console.log('SKIPPED: playwright-core is not installed. Run: npm i -D playwright-core');
  process.exit(0);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvPath = join(root, 'datasets', 'stuck-10k', 'ten-thousand-stuck.csv');
const expectedPath = join(root, 'datasets', 'stuck-10k', 'ten-thousand-stuck.expected.json');
if (!existsSync(csvPath)) {
  console.log('The 10,000-stuck file is missing. Run: npm run make-stuck-10k');
  process.exit(1);
}
const expected = JSON.parse(readFileSync(expectedPath, 'utf8'));
const page_url = pathToFileURL(join(root, 'dist', 'stuck-candidates.html')).href;
const shotDir = join(root, 'evidence', 'e2e-10k');
mkdirSync(shotDir, { recursive: true });
for (const f of readdirSync(shotDir)) if (f.endsWith('.png')) rmSync(join(shotDir, f)); // no stale pictures from an older run
const work = mkdtempSync(join(tmpdir(), 'stuck-e2e-'));

const candidates = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = candidates.find((p) => existsSync(p));
if (!executablePath) {
  console.log('No Chrome, Edge or Brave found. Set BROWSER to the path of one.');
  process.exit(1);
}

const results = [];
const images = [];
const timings = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`);
};
const n = (x) => Number(x).toLocaleString('en-US');

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push('PAGE ERROR ' + e.message));
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) problems.push('CONSOLE ' + m.type() + ' ' + m.text());
});
// Pretend today is 16 Dec 2026 so the "old export" warning is the same on every run.
await page.clock.install({ time: new Date('2026-12-16T10:00:00') });
// Catch the email link instead of opening a mail program.
await page.addInitScript(() => {
  window.__mail = [];
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.href.startsWith('mailto:')) {
      window.__mail.push(this.href);
      return;
    }
    return orig.call(this);
  };
});

let shotNo = 0;
async function shot(name, description) {
  shotNo++;
  const file = `${String(shotNo).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: join(shotDir, file) });
  images.push({ file, description });
}
const sidebarManagers = () =>
  page.$$eval('.mgr', (els) => els.map((e) => ({ name: e.querySelector('.nm').textContent, stuck: Number(e.querySelector('.badge').textContent), selected: e.getAttribute('aria-current') === 'true' })));
const selectManager = (name) => page.locator('.mgr', { hasText: name }).first().click();
// reads the first table in the list (the stuck table) straight from the page
const readStuckTable = () =>
  page.evaluate(() => {
    const t = document.querySelector('.sheet table');
    const rows = [];
    for (const tr of t.querySelectorAll('tr')) {
      const td = tr.querySelectorAll('td');
      if (td.length !== 6) continue;
      const m = /(\d+) days\s*limit (\d+), over by (\d+)/.exec(td[4].innerText.replace(/\n/g, ' '));
      rows.push({ name: td[0].innerText.split('\n')[0], email: td[1].innerText, days: +m[1], limit: +m[2], over: +m[3], tint: /background:(#[0-9a-f]+)/i.exec(td[0].getAttribute('style'))[1] });
    }
    return rows;
  });

try {
  // ------------------------------------------------------------ 1. start screen, then drop the file in
  await page.goto(page_url);
  await page.waitForSelector('.drop');
  await shot('start-screen', 'The start screen, before any file is chosen.');

  const t0 = Date.now();
  await page.setInputFiles('input[type=file]', csvPath);
  await page.waitForSelector('.sheet', { timeout: 120000 });
  const loadMs = Date.now() - t0;
  timings.push(['Drop the 11,950-row file -> first list on screen', loadMs]);
  check('the 11,950-row file opens and a list appears', true, `${(loadMs / 1000).toFixed(2)} s`);

  // ------------------------------------------------------------ 2. the old-export warning, then the one-click fix
  const bannerText = await page.locator('.banner').innerText();
  check('an old export gets the warning with a one-click fix', /newest date in this file is 30 Nov 2026/.test(bannerText) && /Count to 30 Nov 2026 instead/.test(bannerText), bannerText.split('\n')[0].slice(0, 110));
  await shot('old-export-warning', 'Counted to today (16 Dec 2026) the file looks older than it is: the page warns and offers a one-click fix.');
  const t1 = Date.now();
  await page.getByRole('button', { name: /Count to 30 Nov 2026 instead/ }).click();
  await page.waitForFunction(() => !document.querySelector('.banner'));
  timings.push(['Change the date and recount 11,950 rows', Date.now() - t1]);
  check('the fix sets the date to 30 Nov 2026', (await page.inputValue('#asof')) === '2026-11-30');

  // ------------------------------------------------------------ 3. the numbers: sidebar against the answer counted while making the file
  const managers = await sidebarManagers();
  const total = managers.reduce((s, m) => s + m.stuck, 0);
  check('the manager badges add up to exactly 10,000 stuck', total === 10000, `${n(total)} stuck across ${managers.length} lists`);
  let allMatch = true;
  const mismatch = [];
  for (const m of managers) {
    const key = m.name.startsWith('Unassigned') ? '__unassigned__' : m.name.toLowerCase();
    const want = expected.perManager[key]?.stuck;
    if (want !== m.stuck) {
      allMatch = false;
      mismatch.push(`${m.name}: page ${m.stuck}, expected ${want}`);
    }
  }
  check('every manager\'s count matches the answer counted while making the file', allMatch, mismatch.join('; ') || managers.map((m) => `${m.name.split(' ')[0]} ${m.stuck}`).join(', '));
  await shot('report-10000-stuck', 'After the fix: 8 hiring managers plus Unassigned, 10,000 stuck in total. Jordan Reyes is selected, most overdue first.');

  // the books
  await page.locator('details.box', { hasText: 'accounted for' }).locator('summary').click();
  const books = await page.locator('details.box', { hasText: 'accounted for' }).innerText();
  const num = (re) => Number((re.exec(books) || [])[1]);
  const ledgerOk = /All 11950 rows accounted for/.test(books) && num(/(\d+) stuck/) === 10000 && num(/(\d+) on track/) === 600 && num(/(\d+) finished/) === 400 && num(/(\d+) could not be checked/) === 250 && num(/(\d+) duplicate rows? merged/) === 700;
  check('"every row accounted for": 10,000 stuck + 600 on track + 400 finished + 250 could not check + 700 merged duplicates = 11,950', ledgerOk, books.replace(/\n/g, ' | ').slice(0, 160));
  await page.locator('.side').evaluate((e) => { e.scrollTop = e.scrollHeight; }); // bring the whole breakdown into view
  await shot('every-row-accounted-for', 'The books balance: every one of the 11,950 rows ended up in exactly one place.');
  await page.locator('details.box', { hasText: 'accounted for' }).locator('summary').click();
  await page.locator('.side').evaluate((e) => { e.scrollTop = 0; });

  // ------------------------------------------------------------ 4. the biggest list, row by row
  const jordan = expected.perManager['jordan reyes'];
  const tJ = Date.now();
  const rows = await readStuckTable();
  timings.push([`Read all ${n(rows.length)} rows of the biggest list from the page`, Date.now() - tJ]);
  check(`Jordan Reyes: ${n(jordan.stuck)} stuck rows are drawn`, rows.length === jordan.stuck, `${n(rows.length)} rows`);
  check('every row really is over its limit (days > limit, "over by" = days - limit)', rows.every((r) => r.days > r.limit && r.over === r.days - r.limit), `smallest overshoot ${Math.min(...rows.map((r) => r.over))}`);
  check('sorted most overdue first, all the way down', rows.every((r, i) => i === 0 || rows[i - 1].over >= r.over), `first ${rows[0].over} over, last ${rows[rows.length - 1].over} over`);
  check('rows are tinted: amber up to 3 over, red beyond', rows.every((r) => r.tint.toLowerCase() === (r.over <= 3 ? '#fff6e5' : '#fdecea')) && rows.some((r) => r.over <= 3) && rows.some((r) => r.over > 3), `${rows.filter((r) => r.over <= 3).length} amber, ${rows.filter((r) => r.over > 3).length} red`);
  check('every row shows an email address', rows.every((r) => /^[^@\s]+@[^@\s]+$/.test(r.email)));
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('biggest-list-top', 'Jordan Reyes, top of the list: the most overdue candidates first, amber and red rows, email in its own column.');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
  await shot('biggest-list-middle', 'Halfway down the same list of 1,752 candidates.');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await shot('biggest-list-bottom', 'The bottom of the page: the "Could not check" section. 44 of Jordan\'s candidates have no date, an unreadable date or an unknown status, each with the reason in plain words.');
  await page.evaluate(() => window.scrollTo(0, 0));

  // ------------------------------------------------------------ 5. every manager, switching quickly
  const switchTimes = [];
  let everyCount = true;
  for (const m of managers) {
    const key = m.name.startsWith('Unassigned') ? '__unassigned__' : m.name.toLowerCase();
    const ts = Date.now();
    await selectManager(m.name);
    await page.waitForFunction((nm) => document.querySelector('.head .mname')?.textContent.startsWith(nm), m.name.split(' (')[0]);
    const count = await page.evaluate(() => [...document.querySelector('.sheet table').querySelectorAll('tr')].length - 1);
    switchTimes.push(Date.now() - ts);
    if (count !== expected.perManager[key].stuck) everyCount = false;
    if (m.name.startsWith('Lee Chen')) await shot('smallest-manager', 'The smallest list: Lee Chen, 389 stuck.');
    if (m.name.startsWith('Unassigned')) await shot('unassigned-list', 'Unassigned: the electricians nobody owns, 1,194 stuck. The page says someone must decide who follows them up.');
  }
  timings.push(['Switch to another manager (slowest of 9)', Math.max(...switchTimes)]);
  timings.push(['Switch to another manager (median of 9)', [...switchTimes].sort((a, b) => a - b)[4]]);
  check('all 9 lists draw exactly their number of stuck rows', everyCount, `slowest switch ${Math.max(...switchTimes)} ms`);

  // ------------------------------------------------------------ 6. urgency changes the answer, and changes back
  await selectManager('Jordan Reyes');
  await page.locator('details.box', { hasText: 'Job urgency' }).locator('summary').first().click();
  const before = (await sidebarManagers()).find((m) => m.name === 'Jordan Reyes').stuck;
  const tU = Date.now();
  await page.locator('.jobrow', { hasText: 'Plumber' }).locator('select').selectOption('urgent');
  await page.waitForTimeout(150);
  const after = (await sidebarManagers()).find((m) => m.name === 'Jordan Reyes').stuck;
  timings.push(['Mark one job Urgent and recount 11,950 rows', Date.now() - tU]);
  check('marking Plumber Urgent flags more of Jordan\'s candidates', after > before, `${n(before)} -> ${n(after)}`);
  await shot('plumber-urgent', 'Plumber set to Urgent: shorter limits, so more of Jordan Reyes\'s candidates are stuck.');
  await page.locator('.jobrow', { hasText: 'Plumber' }).locator('select').selectOption('standard');
  await page.waitForTimeout(100);
  const back = (await sidebarManagers()).find((m) => m.name === 'Jordan Reyes').stuck;
  check('setting it back to Standard restores exactly 1,752', back === jordan.stuck);
  check('the 10,000 total is unchanged after switching back', (await sidebarManagers()).reduce((s, m) => s + m.stuck, 0) === 10000);
  await page.locator('details.box', { hasText: 'Job urgency' }).locator('summary').first().click();

  // ------------------------------------------------------------ 7. a list this long is not for email: CSV only
  const bar = page.locator('.actions');
  const barText = await bar.innerText();
  const buttons = await bar.locator('button').allInnerTexts();
  const disabled = await bar.locator('button[disabled]').allInnerTexts();
  check('Jordan has 1,796 rows, so "Open in email" and "Copy for email" are switched off', disabled.length === 2 && disabled.includes('Open in email') && disabled.includes('Copy for email'), `disabled: ${disabled.join(', ')}`);
  check('only the CSV download is offered (no HTML download, no address box)', buttons.join('|') === 'Open in email|Copy for email|Download CSV|Mark as sent' && (await page.locator('#to').count()) === 0, buttons.join(' | '));
  check('the page says why, in plain words', /1,796 candidates is too many to read in an email \(the limit is 10\)/.test(barText) && /Download the CSV instead/.test(barText), barText.split('\n')[0]);
  await page.getByRole('button', { name: 'Open in email' }).click({ force: true, timeout: 2000 }).catch(() => {}); // try anyway
  await page.getByRole('button', { name: 'Copy for email' }).click({ force: true, timeout: 2000 }).catch(() => {});
  check('even a forced click on the switched-off buttons does nothing: no mail link, no next-steps box', (await page.evaluate(() => window.__mail.length)) === 0 && (await page.locator('.steps-panel').count()) === 0);
  await shot('long-list-csv-only', 'A list this long (1,796 rows) is not for email: Open in email and Copy for email are greyed out, the reason is shown, and Download CSV is the main button.');
  await page.getByRole('button', { name: 'Mark as sent' }).click();
  const progress = await page.locator('.progress .ptext').innerText();
  check('"Mark as sent" (for a CSV sent another way) moves the progress to 1 of 8', /Emails sent: 1 of 8/.test(progress), progress);
  await shot('progress-1-of-8', 'Progress through the Monday job: 1 of 8 managers done, with a tick next to Jordan Reyes.');

  // ------------------------------------------------------------ 8. downloads, checked file by file
  const savePath = (name) => join(work, name);
  let [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  await dl.saveAs(savePath('jordan.csv'));
  const jcsv = parseCsv(readFileSync(savePath('jordan.csv'), 'utf8').replace(/^\ufeff/, '')).records.map((r) => r.cells);
  const jhead = jcsv[0];
  const jstuck = jcsv.slice(1).filter((r) => r[0] === 'Stuck');
  check('Jordan\'s CSV has an Email column right after the candidate, and one line per stuck candidate', jhead[2] === 'Candidate' && jhead[3] === 'Email' && jstuck.length === jordan.stuck && jstuck.every((r) => /@/.test(r[3])), `${n(jstuck.length)} stuck lines + ${jcsv.length - 1 - jstuck.length} could-not-check lines`);
  check('in the CSV every stuck line is over its limit', jstuck.every((r) => Number(r[7]) > Number(r[8]) && Number(r[9]) === Number(r[7]) - Number(r[8])));
  check('no CSV cell can run as a spreadsheet formula', jcsv.flat().every((c) => !/^[=+\-@\t\r]/.test(c)));

  [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'All managers in one CSV' }).click()]);
  await dl.saveAs(savePath('all.csv'));
  const all = parseCsv(readFileSync(savePath('all.csv'), 'utf8').replace(/^\ufeff/, '')).records.map((r) => r.cells).slice(1);
  const allStuck = all.filter((r) => r[0] === 'Stuck');
  const per = {};
  for (const r of allStuck) per[r[1]] = (per[r[1]] || 0) + 1;
  check('the all-managers CSV has exactly 10,000 stuck lines', allStuck.length === 10000, `${n(allStuck.length)} stuck + ${all.length - allStuck.length} could not check`);
  check('the all-managers CSV has no candidate listed twice for the same job', new Set(allStuck.map((r) => r[3] + '|' + r[4] + '|' + r[2])).size === allStuck.length);
  check('the all-managers CSV per-manager counts match the answer', Object.entries(expected.perManager).every(([, e]) => per[e.name] === e.stuck));

  // ------------------------------------------------------------ 9. a fresh drop, from the start
  await page.reload();
  await page.waitForSelector('.drop');
  const t2 = Date.now();
  await page.setInputFiles('input[type=file]', csvPath);
  await page.waitForSelector('.sheet', { timeout: 120000 });
  timings.push(['Load the file again after a page reload', Date.now() - t2]);
  await page.locator('.mgr', { hasText: 'Jordan Reyes' }).click();
  check('after a reload the long list is still CSV only', (await page.locator('.actions button[disabled]').count()) === 2 && (await page.locator('#to').count()) === 0);
  const stored = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
  const someCandidates = parseCsv(readFileSync(csvPath, 'utf8')).records.slice(1, 3001).map((r) => r.cells[1]).filter((e) => e && e !== 'jordan.reyes@example.com');
  check('nothing about the 3,000 candidates checked was saved in the browser (only the manager address and urgency)', someCandidates.every((e) => !stored.includes(e)) && Object.keys(JSON.parse(JSON.parse(stored)['stuck-candidates:settings:v1'])).sort().join() === 'emails,urgency,version', `stored: ${stored.length} characters`);
} catch (e) {
  check('the test ran to the end', false, e.message.split('\n')[0]);
} finally {
  check('the browser logged no errors or warnings', problems.length === 0, problems.slice(0, 3).join(' | '));
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}

// ---------------------------------------------------------------- write the report
const failed = results.filter((r) => !r.ok);
const md = [];
md.push('# End-to-end test: 10,000 stuck candidates');
md.push('');
md.push(`**${results.length - failed.length} of ${results.length} checks passed.**`);
md.push('');
md.push(`- File: \`datasets/stuck-10k/ten-thousand-stuck.csv\`, ${n(expected.totals.rowsIn)} rows: **10,000 stuck**, ${n(expected.totals.ok)} on track, ${n(expected.totals.final)} finished, ${n(expected.totals.cantTell)} that cannot be checked (no date, unreadable date, unknown status), ${n(expected.totals.mergedAway)} duplicate rows. 8 hiring managers plus candidates with no manager. Three date formats. Shuffled.`);
md.push('- The expected numbers were counted while the file was made, from the limits in the definition, not by the tool. The generator also checks that the tool agrees before it writes the file.');
md.push(`- Browser: Playwright ${JSON.parse(readFileSync(join(root, 'node_modules', 'playwright-core', 'package.json'), 'utf8')).version} driving ${executablePath.split(/[\\/]/).slice(-3, -2)[0] || 'Chromium'} (headless), page size 1440 x 900. Machine: ${os.cpus()[0].model.trim()}, ${(os.totalmem() / 1073741824).toFixed(0)} GB RAM.`);
md.push('- The clock is fixed at 16 Dec 2026 so the "old export" warning is the same every run.');
md.push('');
md.push('## Checks');
md.push('');
md.push('| | Check | Detail |');
md.push('|:-:|---|---|');
for (const r of results) md.push(`| ${r.ok ? 'PASS' : '**FAIL**'} | ${r.name} | ${String(r.detail).replace(/\|/g, '/')} |`);
md.push('');
md.push('## How fast it was');
md.push('');
md.push('| Step | Time |');
md.push('|---|---:|');
for (const [name, ms] of timings) md.push(`| ${name} | ${ms >= 1000 ? (ms / 1000).toFixed(2) + ' s' : ms + ' ms'} |`);
md.push('');
md.push('## Pictures');
md.push('');
for (const im of images) {
  md.push(`### ${im.description}`);
  md.push('');
  md.push(`![${im.file}](${im.file})`);
  md.push('');
}
writeFileSync(join(shotDir, 'RESULTS.md'), md.join('\n'));
console.log(`\n${results.length - failed.length} of ${results.length} checks passed. ${images.length} pictures and RESULTS.md are in evidence/e2e-10k/`);
process.exit(failed.length ? 1 : 0);
