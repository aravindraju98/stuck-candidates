// Speed and memory of the engine on large, messy files.
//   node --expose-gc tests/benchmark.js            (sizes 1k .. 250k, 3 runs each, writes evidence/benchmark.md)
//   node --expose-gc tests/benchmark.js 10000      (one size)
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { prepareBytes, evaluate } from '../src/core/pipeline.js';
import { managerEmailHtml, managerCsv, allManagersCsv } from '../src/core/export.js';
import { makeMessyCsv } from './messy-data.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIZES = process.argv[2] ? [Number(process.argv[2])] : [1000, 10000, 50000, 100000, 250000];
const RUNS = 3;
const AS_OF = '2026-11-30';
const enc = new TextEncoder();

function time(fn) {
  const t0 = performance.now();
  const out = fn();
  return [performance.now() - t0, out];
}
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const mb = (b) => (b / 1048576).toFixed(0);
const fmt = (ms) => (ms < 10 ? ms.toFixed(1) : ms < 1000 ? ms.toFixed(0) : (ms / 1000).toFixed(2) + ' s').toString();
const ms = (v) => (typeof v === 'string' ? v : v < 1000 ? fmt(v) + ' ms' : fmt(v));

const results = [];
for (const n of SIZES) {
  const text = makeMessyCsv(n);
  const bytes = enc.encode(text);
  const runs = { prepare: [], evaluate: [], reeval: [], html: [], csv: [], allcsv: [] };
  let report;
  let biggest;
  let htmlSize = 0;
  let csvSize = 0;
  let allSize = 0;
  let peakRss = 0;
  for (let i = 0; i < (n >= 100000 ? 2 : RUNS); i++) {
    if (global.gc) global.gc();
    const [tp, prepared] = time(() => prepareBytes(bytes));
    const [te, rep] = time(() => evaluate(prepared, { asOf: AS_OF, urgency: {} }));
    const [tr] = time(() => evaluate(prepared, { asOf: AS_OF, urgency: { plumber: 'urgent', painter: 'relaxed' } }));
    report = rep;
    biggest = [...rep.managers].sort((a, b) => b.stuck.length - a.stuck.length)[0];
    const [th, html] = time(() => managerEmailHtml(biggest, rep));
    const [tc, csv] = time(() => managerCsv(biggest));
    const [ta, all] = time(() => allManagersCsv(rep));
    htmlSize = html.length;
    csvSize = csv.length;
    allSize = all.length;
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    runs.prepare.push(tp);
    runs.evaluate.push(te);
    runs.reeval.push(tr);
    runs.html.push(th);
    runs.csv.push(tc);
    runs.allcsv.push(ta);
    if (!rep.ledger.balanced) throw new Error(`ledger does not balance at ${n} rows`);
  }
  // whole command-line run, including starting Node and writing every file
  const tmpDir = join(root, 'out', `bench-${n}`);
  mkdirSync(join(root, 'out'), { recursive: true });
  writeFileSync(join(root, 'out', `bench-${n}.csv`), text);
  const c0 = performance.now();
  execFileSync(process.execPath, [join(root, 'cli', 'stuck.js'), join(root, 'out', `bench-${n}.csv`), '--as-of', AS_OF, '--out', tmpDir], { stdio: 'ignore' });
  const cli = performance.now() - c0;
  rmSync(tmpDir, { recursive: true, force: true });
  rmSync(join(root, 'out', `bench-${n}.csv`), { force: true });

  const total = median(runs.prepare) + median(runs.evaluate);
  results.push({
    n,
    fileMb: (bytes.length / 1048576).toFixed(1),
    prepare: median(runs.prepare),
    evaluate: median(runs.evaluate),
    reeval: median(runs.reeval),
    total,
    rate: Math.round(n / (total / 1000)),
    html: median(runs.html),
    htmlMb: (htmlSize / 1048576).toFixed(1),
    csv: median(runs.csv),
    csvMb: (csvSize / 1048576).toFixed(1),
    allcsv: median(runs.allcsv),
    biggestStuck: biggest.stuck.length,
    ledger: report.ledger,
    rss: mb(peakRss),
    cli,
  });
  console.log(`${n} rows: read+clean ${ms(median(runs.prepare))}, decide ${ms(median(runs.evaluate))}, whole CLI run ${ms(cli)}`);
}

const cpu = os.cpus()[0];
const md = [];
md.push('# Benchmark');
md.push('');
md.push(`Engine only (no browser): reading and cleaning the file, then deciding who is stuck. Median of ${RUNS} runs (2 for 100,000+ rows).`);
md.push('');
md.push(`- Machine: ${cpu.model.trim()}, ${os.cpus().length} threads, ${(os.totalmem() / 1073741824).toFixed(0)} GB RAM, ${os.platform()} ${os.release()}`);
md.push(`- Node ${process.version}. Run on ${new Date().toISOString().slice(0, 10)}.`);
md.push('- The test files are generated (`makeMessyCsv` in `tests/messy-data.js`): 3 date formats, 1.5% blank or unreadable dates, 5% exact duplicate rows, 6 managers incl. blank, 3% missing emails, an extra column, Windows line endings.');
md.push('- Budget from the definition of done: a 10,000-row file in a few seconds.');
md.push('');
md.push('| Rows | File size | Read + clean | Decide who is stuck | Total | Rows per second | Change one job\'s urgency (re-decide) | Peak memory |');
md.push('|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of results) md.push(`| ${r.n.toLocaleString('en-US')} | ${r.fileMb} MB | ${ms(r.prepare)} | ${ms(r.evaluate)} | **${ms(r.total)}** | ${r.rate.toLocaleString('en-US')} | ${ms(r.reeval)} | ${r.rss} MB |`);
md.push('');
md.push('## Making the outputs (biggest manager in each file)');
md.push('');
md.push('| Rows | Stuck for the biggest manager | Email/HTML table | Manager CSV | All managers CSV | Whole command-line run (start Node, read, write every file) |');
md.push('|---:|---:|---:|---:|---:|---:|');
for (const r of results) md.push(`| ${r.n.toLocaleString('en-US')} | ${r.biggestStuck.toLocaleString('en-US')} | ${ms(r.html)} (${r.htmlMb} MB) | ${ms(r.csv)} (${r.csvMb} MB) | ${ms(r.allcsv)} | ${ms(r.cli)} |`);
md.push('');
md.push('## Every size kept the books straight');
md.push('');
md.push('| Rows | Stuck | On track | Finished | Could not check | Merged duplicates | Adds up |');
md.push('|---:|---:|---:|---:|---:|---:|:---:|');
for (const r of results) {
  const L = r.ledger;
  md.push(`| ${r.n.toLocaleString('en-US')} | ${L.stuck.toLocaleString('en-US')} | ${L.ok.toLocaleString('en-US')} | ${L.final.toLocaleString('en-US')} | ${L.cantTell.toLocaleString('en-US')} | ${L.mergedAway.toLocaleString('en-US')} | ${L.balanced ? 'yes' : '**NO**'} |`);
}
md.push('');
if (SIZES.length > 1) {
  mkdirSync(join(root, 'evidence'), { recursive: true });
  writeFileSync(join(root, 'evidence', 'benchmark.md'), md.join('\n') + '\n');
  console.log('\nWrote evidence/benchmark.md');
} else {
  console.log('\n' + md.join('\n'));
}
