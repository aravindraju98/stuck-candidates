// How the real page copes with big files, in a real browser (Chrome, Edge or Brave).
//   node tests/benchmark-browser.mjs                       (finds a browser itself)
//   BROWSER="C:/path/to/chrome.exe" node tests/benchmark-browser.mjs 10000 100000
// Needs Node 22+ (built-in WebSocket). Writes evidence/benchmark-browser.md when run with the default sizes.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import os from 'node:os';
import { makeMessyCsv } from './messy-data.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = pathToFileURL(join(root, 'dist', 'stuck-candidates.html')).href;
const SIZES = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1000, 10000, 50000, 100000];
const PORT = 9400 + Math.floor(Math.random() * 400);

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
  console.error('No Chrome, Edge or Brave found. Set BROWSER to the path of one.');
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'stuck-bench-'));
const proc = spawn(browserPath, ['--headless', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(work, 'profile')}`, 'about:blank'], { stdio: 'ignore' });
const cleanup = () => {
  try {
    proc.kill();
  } catch (e) {
    /* already gone */
  }
};
process.on('exit', cleanup);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let version;
for (let i = 0; i < 60 && !version; i++) {
  try {
    version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  } catch (e) {
    await sleep(250);
  }
}
if (!version) {
  cleanup();
  console.error('The browser did not start.');
  process.exit(1);
}

const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
const send = (method, params = {}, timeoutMs = 300000) =>
  new Promise((res, rej) => {
    const i = ++id;
    const t = setTimeout(() => rej(new Error(`${method} timed out`)), timeoutMs);
    pending.set(i, (m) => {
      clearTimeout(t);
      res(m);
    });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description));
  return r.result.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Performance.enable');
const rows = [];

try {
  for (const n of SIZES) {
    const csvPath = join(work, `export-${n}.csv`);
    writeFileSync(csvPath, makeMessyCsv(n));
    await send('Page.navigate', { url: page });
    await sleep(800);
    await js(`(() => { const d = document.querySelector('input[type=file]'); window.__n = d; return true })()`);
    const doc = (await send('DOM.getDocument', { depth: 0 })).result.root.nodeId;
    const input = (await send('DOM.querySelector', { nodeId: doc, selector: 'input[type=file]' })).result.nodeId;

    // 1. drop the file -> first manager's list is on screen
    const t0 = performance.now();
    await send('DOM.setFileInputFiles', { nodeId: input, files: [csvPath.replaceAll('\\', '/')] });
    let ready = false;
    while (performance.now() - t0 < 240000 && !ready) {
      ready = await js(`!!document.querySelector('.sheet')`).catch(() => false);
      if (!ready) await sleep(15);
    }
    const loadMs = performance.now() - t0;
    if (!ready) throw new Error('page never showed the list');
    const info = await js(`(() => ({ nodes: document.getElementsByTagName('*').length, tableRows: document.querySelectorAll('.sheet tr').length, ledger: (document.body.innerText.match(/\\d+ rows in = [^\\n]+/) || [''])[0], ok: document.body.innerText.includes('Every row is accounted for') }))()`);

    // 2. switch to the next manager
    const t1 = performance.now();
    await js(`(() => { const b = document.querySelectorAll('.mgr'); (b[1] || b[0]).click(); return true })()`);
    await js('1');
    const switchMs = performance.now() - t1;

    // 3. change one job's urgency (recalculate + redraw)
    const t2 = performance.now();
    await js(`(() => { const s = document.querySelector('.jobrow select'); s.value = 'urgent'; s.dispatchEvent(new Event('change')); return true })()`);
    await js('1');
    const urgencyMs = performance.now() - t2;

    // 4. build the download (CSV) for the selected manager
    const t3 = performance.now();
    await js(`(() => { const b = [...document.querySelectorAll('.actions button')].find(x => x.innerText === 'Download CSV'); window.__dl = 0; const o = URL.createObjectURL; URL.createObjectURL = function (blob) { window.__dl = blob.size; return o.call(URL, blob); }; b.click(); return true })()`);
    const csvBytes = await js('window.__dl');
    const csvMs = performance.now() - t3;

    const metrics = (await send('Performance.getMetrics')).result.metrics;
    const heap = metrics.find((m) => m.name === 'JSHeapUsedSize')?.value || 0;
    rows.push({ n, fileMb: (makeMessyCsv(n).length / 1048576).toFixed(1), loadMs, switchMs, urgencyMs, csvMs, csvMb: (csvBytes / 1048576).toFixed(1), heapMb: (heap / 1048576).toFixed(0), ...info });
    console.log(`${n} rows: file dropped -> list on screen ${(loadMs / 1000).toFixed(2)} s, ${info.tableRows} table rows, ${info.nodes} page elements, switch manager ${switchMs.toFixed(0)} ms`);
  }
} finally {
  ws.close();
  cleanup();
  await sleep(500);
  rmSync(work, { recursive: true, force: true });
}

const md = ['# Benchmark: the real page in a real browser', ''];
md.push(`- Browser: ${version.Browser} (headless). Machine: ${os.cpus()[0].model.trim()}, ${(os.totalmem() / 1073741824).toFixed(0)} GB RAM.`);
md.push('- Same generated messy files as `tests/messy-data.js`. The file is chosen the way a user would (file input), and the clock stops when the first manager\'s list is on screen.');
md.push('');
md.push('| Rows | File | Drop file -> list on screen | Table rows drawn | Page elements | Switch manager | Change a job\'s urgency | Build manager CSV | Browser memory | Rows add up |');
md.push('|---:|---:|---:|---:|---:|---:|---:|---:|---:|:---:|');
for (const r of rows) md.push(`| ${r.n.toLocaleString('en-US')} | ${r.fileMb} MB | **${(r.loadMs / 1000).toFixed(2)} s** | ${r.tableRows.toLocaleString('en-US')} | ${r.nodes.toLocaleString('en-US')} | ${r.switchMs.toFixed(0)} ms | ${r.urgencyMs.toFixed(0)} ms | ${r.csvMs.toFixed(0)} ms (${r.csvMb} MB) | ${r.heapMb} MB | ${r.ok ? 'yes' : '**NO**'} |`);
md.push('');
if (process.argv.length <= 2) {
  mkdirSync(join(root, 'evidence'), { recursive: true });
  writeFileSync(join(root, 'evidence', 'benchmark-browser.md'), md.join('\n') + '\n');
  console.log('\nWrote evidence/benchmark-browser.md');
} else console.log('\n' + md.join('\n'));
process.exit(0);
