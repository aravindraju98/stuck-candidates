// Writes the made-up demo export to out/demo-export.csv (used by `npm run demo`).
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DEMO_CSV } from '../build/demo-data.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'demo-export.csv'), DEMO_CSV);
writeFileSync(join(dir, 'job_urgency.txt'), 'Job Title,Urgency\nHVAC Technician,Urgent\nPlumber,Urgent\nOffice Assistant,Relaxed\n');
console.log('Wrote out/demo-export.csv and out/job_urgency.txt');
