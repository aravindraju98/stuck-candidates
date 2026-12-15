// Writes every test CSV from tests/cases.js into tests/fixtures/cases/.
// Run:  node tests/make-fixtures.js
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CASES, caseFileName, caseBytes } from './cases.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'cases');
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) rmSync(join(dir, f));
for (const c of CASES) writeFileSync(join(dir, caseFileName(c)), caseBytes(c));
console.log(`Wrote ${CASES.length} files to tests/fixtures/cases/`);
