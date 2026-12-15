// Joins the core files, the screen code, the style sheet and the made-up demo data
// into ONE html file: dist/stuck-candidates.html. Needs only Node.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DEMO_CSV } from './demo-data.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

// Order matters: a file may only use things from files above it.
const CORE = ['errors', 'text', 'input', 'csv', 'columns', 'dates', 'rules', 'settings', 'pipeline', 'export'];

function plainScript(source) {
  return source
    .replace(/^import .*$/gm, '') // single-line imports only
    .replace(/^export\s+/gm, '');
}

const sampleLiteral = JSON.stringify(DEMO_CSV).replace(/</g, '\\u003c');

const js =
  '(function () {\n"use strict";\n' +
  CORE.map((n) => `// ---- core/${n}.js ----\n` + plainScript(read(`src/core/${n}.js`))).join('\n') +
  '\n// ---- ui/app.js ----\n' +
  plainScript(read('src/ui/app.js')).replace('__SAMPLE_CSV__', () => sampleLiteral) +
  '\n})();\n';

if (/<\/script/i.test(js)) throw new Error('The script contains "</script", which would end the page early.');

const html = read('src/ui/template.html')
  .replace('/*__CSS__*/', () => read('src/ui/style.css'))
  .replace('/*__JS__*/', () => js);

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'stuck-candidates.html'), html);
console.log(`Built dist/stuck-candidates.html (${Math.round(html.length / 1024)} KB)`);
