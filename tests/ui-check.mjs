// Drives the real page in a real browser and checks what a person would see and do.
//   node tests/ui-check.mjs            (finds Chrome, Edge or Brave; or set BROWSER=path)
// Saves screenshots to evidence/ui/. Needs Node 22+ (built-in WebSocket).
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import './make-fixtures.js'; // the test CSV files are written fresh, they are not kept in git
import './make-messy-datasets.js';
import { DEMO_CSV } from '../build/demo-data.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = pathToFileURL(join(root, 'dist', 'stuck-candidates.html')).href;
const shotDir = join(root, 'evidence', 'ui');
const allFinished = join(root, 'tests', 'fixtures', 'cases', '03-all-finished-nothing-stuck.csv').replaceAll('\\', '/');
const normal = join(root, 'tests', 'fixtures', 'cases', '01-normal-small.csv').replaceAll('\\', '/');
const PORT = 9300 + Math.floor(Math.random() * 90);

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
const browserPath = candidates.find((p) => existsSync(p));
if (!browserPath) {
  console.log('SKIPPED: no Chrome, Edge or Brave found (set BROWSER to the path of one).');
  process.exit(0);
}

mkdirSync(shotDir, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'stuck-ui-'));
const sample = join(work, 'demo-export.csv').replaceAll('\\', '/');
writeFileSync(sample, DEMO_CSV);
const proc = spawn(browserPath, ['--headless', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(work, 'profile')}`, 'about:blank'], { stdio: 'ignore' });
const stop = () => {
  try {
    proc.kill();
  } catch (e) {
    /* already gone */
  }
};
process.on('exit', stop);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try {
    await fetch(`http://127.0.0.1:${PORT}/json/version`);
    up = true;
  } catch (e) {
    await sleep(250);
  }
}
if (!up) {
  stop();
  console.log('FAILED: the browser did not start');
  process.exit(1);
}

const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
const problems = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') problems.push('EXCEPTION ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
  else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) problems.push('CONSOLE ' + msg.params.args.map((a) => a.value || a.description).join(' '));
  else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push('LOG ' + msg.params.entry.text);
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const js = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result.exceptionDetails) throw new Error('page script failed: ' + (r.result.exceptionDetails.exception?.description || ''));
  return r.result.result.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(shotDir, name + '.png'), Buffer.from(r.result.data, 'base64'));
};
const chooseFile = async (path) => {
  const doc = (await send('DOM.getDocument', { depth: 0 })).result.root.nodeId;
  const node = (await send('DOM.querySelector', { nodeId: doc, selector: 'input[type=file]' })).result.nodeId;
  await send('DOM.setFileInputFiles', { nodeId: node, files: [path] });
  await sleep(500);
};
const text = (sel = 'body') => js(`document.querySelector(${JSON.stringify(sel)})?.innerText || ''`);
const click = (sel, contains) => js(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.innerText.includes(${JSON.stringify(contains || '')})); if (!el) throw new Error('no ${sel} with text ${contains || ''}'); el.click(); return true; })()`);
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  -> ' + extra : ''}`);

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
// Pretend today is 15 Dec 2026 so the "old export" warning does not depend on the real date.
await send('Page.addScriptToEvaluateOnNewDocument', { source: "(() => { const R = Date; const fixed = new R('2026-12-15T10:00:00').getTime(); class D extends R { constructor(...a) { if (a.length === 0) super(fixed); else super(...a); } static now() { return fixed; } } window.Date = D; })()" });
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
await send('Emulation.setFocusEmulationEnabled', { enabled: true });

try {
  // ---- start screen ----
  await send('Page.navigate', { url: page });
  await sleep(900);
  await shot('01-start');
  check('drop zone can be reached and used with the keyboard', (await js(`(() => { const d = document.querySelector('.drop'); return d.getAttribute('role') === 'button' && d.tabIndex === 0; })()`)) === true);

  // ---- an old export: today is long after the file's dates ----
  await chooseFile(sample);
  await shot('02-old-export-warning');
  let body = await text();
  check('older export: a clear warning with a one-click fix', body.includes('days before the day being counted to') && body.includes('Count to 30 Nov 2026 instead'));
  await click('.banner button', 'Count to');
  await sleep(300);
  body = await text();
  check('the fix sets the date and the warning goes away', !body.includes('days before the day being counted to') && (await js(`document.getElementById('asof').value`)) === '2026-11-30');
  check('side bar shows progress through the Monday job', body.includes('Emails sent: 0 of 2'));
  check('checks are folded into one calm line', body.includes('All 26 rows accounted for'));
  check('job urgency is folded away until needed', (await js(`document.querySelector('.box').open`)) === false && body.includes('all Standard'));
  await shot('03-report');

  // ---- severity colours ----
  await click('.mgr', 'Casey Nguyen');
  await sleep(200);
  const caseySheet = await js(`document.querySelector('.sheet').innerHTML`);
  check('days over the limit are coloured: amber when a little over, red when well over', caseySheet.includes('#b54708') && caseySheet.includes('#b42318'));
  await click('.mgr', 'Jordan Reyes');
  await sleep(200);

  // ---- keyboard ----
  await js(`document.querySelector('[data-focus="mgr:jordan reyes"]').focus()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
  await sleep(300);
  check('arrow keys move between managers and keep the focus', (await js(`document.querySelector('.mgr[aria-current=true]').innerText`)).includes('Casey Nguyen') && (await js(`document.activeElement.getAttribute('data-focus')`)) === 'mgr:casey nguyen');

  // ---- urgency keeps focus and place ----
  await js(`document.querySelector('.box summary').click()`);
  await sleep(100);
  await js(`(() => { const s = [...document.querySelectorAll('.jobrow')].find(r => r.innerText.startsWith('HVAC')).querySelector('select'); s.focus(); s.value = 'urgent'; s.dispatchEvent(new Event('change')); })()`);
  await sleep(300);
  check('changing a job keeps the keyboard focus on that dropdown', (await js(`document.activeElement.getAttribute('data-focus')`)) === 'job:hvac technician');
  check('the folded job box says what changed and stays open', (await text('.side')).includes('1 changed') && (await js(`document.querySelector('.box').open`)) === true);

  // ---- email, then "what next" ----
  await js(`window.__mail = []; const orig = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) { window.__mail.push(this.href); return; } return orig.call(this); };`);
  await js(`(() => { const i = document.getElementById('to'); i.value = 'casey@example.com'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); })()`);
  await click('.actions button', 'Open in email');
  await sleep(700);
  const steps = await text('.steps-panel');
  await shot('04-what-next');
  check('after Open in email the next steps stay on screen (no vanishing toast)', steps.includes('The full list is copied') && /(Ctrl|Cmd)\+V/.test(steps) && steps.includes('press Send'), steps.split('\n')[0]);
  check('the email link carries the address and subject', (await js('window.__mail.length')) === 1 && (await js('decodeURIComponent(window.__mail[0])')).startsWith('mailto:casey@example.com?subject=Stuck candidates for Casey Nguyen'));
  await click('.steps-panel button', 'sent it');
  await sleep(300);
  body = await text('.side');
  check('"I\'ve sent it" updates the progress and marks the manager', body.includes('Emails sent: 1 of 2') && body.includes('marked as sent'));
  check('the header shows it too, and the primary button steps back', (await text('.head')).includes('marked as sent') && (await js(`!document.querySelector('.actions .btn.primary')`)));
  await click('.actions button', 'Marked as sent');
  await sleep(200);
  check('it can be undone', (await text('.side')).includes('Emails sent: 0 of 2'));
  await shot('05-manager-view');

  // ---- the saved address comes back next time ----
  await send('Page.navigate', { url: page });
  await sleep(700);
  await chooseFile(sample);
  await click('.mgr', 'Casey Nguyen');
  await sleep(300);
  check('next Monday: the saved email address is already filled in', (await js(`document.getElementById('to').value`)) === 'casey@example.com');
  await click('.mgr', 'Jordan Reyes');
  await sleep(200);

  // ---- nothing stuck ----
  await chooseFile(allFinished);
  await sleep(300);
  body = await text('.main');
  await shot('06-nothing-stuck');
  check('a manager with nothing stuck gets a calm message, not email buttons', body.includes('there is nothing to send this week') && (await js(`document.querySelectorAll('.actions button').length`)) === 0);
  check('no progress bar when nobody needs an email', !(await text('.side')).includes('Emails sent'));

  // ---- drop a file anywhere ----
  const fileText = readFileSync(normal, 'utf8');
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(fileText || 'x')}], 'dropped.csv')); window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); })()`);
  await sleep(500);
  check('dropping a file anywhere on the report screen loads it', (await text('.topbar')).includes('dropped.csv'));
  check('the drop overlay is gone afterwards', (await js(`!document.body.classList.contains('dragging')`)) === true);

  // ---- the messy datasets, on the real page ----
  const datasets = ['01-european-excel-export', '02-copy-paste-chaos', '03-duplicates-and-multi-job', '04-date-disasters', '05-ten-thousand-rows', '06-broken-and-hostile', '07-a-real-monday'];
  for (const name of datasets) {
    const t0 = Date.now();
    await chooseFile(join(root, 'datasets', name + '.csv').replaceAll('\\', '/'));
    let shown = false;
    for (let i = 0; i < 200 && !shown; i++) {
      shown = await js(`!!document.querySelector('.sheet') || !!document.querySelector('.error')`);
      if (!shown) await sleep(50);
    }
    const t = await text();
    const ok = (await js(`!!document.querySelector('.sheet')`)) && !(await js(`!!document.querySelector('.error')`)) && /accounted for/.test(t);
    check(`messy dataset ${name}: opens, lists managers, every row accounted for`, ok, `${Date.now() - t0} ms`);
    if (name === '07-a-real-monday') {
      // Jordan Reyes has 29 stuck here: too long for an email
      await click('.mgr', 'Jordan Reyes');
      await sleep(200);
      const labels = await js(`[...document.querySelectorAll('.actions button')].map(b => b.innerText + (b.disabled ? ' (off)' : '')).join(' | ')`);
      check('a list over 10 rows switches email off and offers the CSV only', labels === 'Open in email (off) | Copy for email (off) | Download CSV | Mark as sent' && (await text('.actions')).includes('too many to read in an email'), labels);
      await shot('09-too-long-for-email');
    }
    if (name === '06-broken-and-hostile' || name === '07-a-real-monday') await shot('07-dataset-' + name.slice(0, 2));
  }
  // the hostile file must not have run anything on the page
  await chooseFile(join(root, 'datasets', '06-broken-and-hostile.csv').replaceAll('\\', '/'));
  await sleep(400);
  check('hostile names are shown as plain text (no injected tags in the page)', (await js(`document.querySelectorAll('.sheet script, .sheet img, .sheet iframe').length`)) === 0 && (await js(`document.querySelector('.sheet').innerText.includes('<script>')`)) === true);
} catch (e) {
  results.push('FAIL  script stopped: ' + e.message);
}

console.log(results.join('\n'));
console.log(problems.length ? 'BROWSER PROBLEMS:\n' + problems.join('\n') : 'No browser errors or warnings.');
ws.close();
stop();
await sleep(400);
rmSync(work, { recursive: true, force: true });
process.exit(results.some((r) => r.startsWith('FAIL')) || problems.length ? 1 : 0);
