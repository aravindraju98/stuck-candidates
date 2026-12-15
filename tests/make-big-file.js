// Makes a large messy export to try the tool on: node tests/make-big-file.js [rows] [file]
import { writeFileSync } from 'node:fs';
const n = Number(process.argv[2]) || 10000;
const file = process.argv[3] || 'big-export.csv';
const statuses = ['New candidate', 'Send Assessment', 'Assessment Completed', 'Interview Requested', 'Interview Scheduled', 'Offer Sent', 'Rejected'];
const managers = ['Dana Wu', 'Mike Torres', '', 'Sam Ortiz'];
const out = ['Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score'];
for (let i = 0; i < n; i++) {
  const day = String((i % 28) + 1).padStart(2, '0');
  const date = i % 3 === 0 ? `2026-11-${day}` : i % 3 === 1 ? `${+day} Nov 2026` : `11/${day}/2026`;
  out.push(`Person ${i},p${i % (n - 50)}@example.com,Job ${i % 9},${managers[i % 4]},${statuses[i % 7]},${i % 97 === 0 ? '' : date},${60 + (i % 40)}`);
}
writeFileSync(file, out.join('\n'));
console.log(`Wrote ${n} rows to ${file}`);
