// Makes the downloadable release in release/: the single HTML file, a plain-text
// README for people who only download it, a SHA-256 fingerprint and a zip.
// Run with: npm run release   (it rebuilds the page first)
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [join(root, 'build', 'build.js')], { stdio: 'inherit' });

const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const html = join(root, 'dist', 'stuck-candidates.html');
const out = join(root, 'release');
const folder = join(out, `stuck-candidates-v${version}`);
rmSync(out, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });

copyFileSync(html, join(folder, 'stuck-candidates.html'));
copyFileSync(html, join(out, 'stuck-candidates.html'));
const kb = Math.round(statSync(html).size / 1024);
const readme = readFileSync(join(root, 'build', 'release-readme.txt'), 'utf8')
  .replace('__VERSION__', version).replace('__SIZE__', String(kb)).replace(/\r?\n/g, '\r\n');
writeFileSync(join(folder, 'README.txt'), readme);
writeFileSync(join(out, 'README.txt'), readme);

const sha = createHash('sha256').update(readFileSync(html)).digest('hex');
writeFileSync(join(out, 'SHA256.txt'), `${sha}  stuck-candidates.html\r\n`);

const zip = join(out, `stuck-candidates-v${version}.zip`);
if (process.platform === 'win32') {
  execFileSync('powershell', ['-NoProfile', '-Command',
    `Compress-Archive -Path '${folder}\\*' -DestinationPath '${zip}'`], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-j', '-r', zip, folder], { stdio: 'inherit' });
}
rmSync(folder, { recursive: true, force: true });
console.log(`\nRelease v${version} is in release/:\n  stuck-candidates.html  (${kb} KB)\n  README.txt\n  SHA256.txt  ${sha}\n  ${zip.split(/[\\/]/).pop()}`);
