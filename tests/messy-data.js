// A deterministic, messy export of any size: the same file every time. Used by the benchmarks.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeMessyCsv(n) {
  const r = rng(12345);
  const statuses = ['New candidate', 'Send Assessment', 'Assessment Completed', 'Interview Requested', 'Interview Scheduled', 'Offer Sent', 'Rejected'];
  const jobs = ['Plumber', 'HVAC Technician', 'Electrician', 'Office Assistant', 'Customer Service Rep', 'Painter', 'Roofer', 'Estimator'];
  const managers = ['Dana Wu', 'Mike Torres', 'Sam Ortiz', 'Priya Rao', 'Lee Chen', ''];
  const months = ['Oct', 'Nov'];
  const pick = (a) => a[Math.floor(r() * a.length)];
  const rows = ['Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score,Source'];
  for (let i = 0; i < n; i++) {
    if (i > 20 && r() < 0.05) {
      rows.push(rows[1 + Math.floor(r() * (rows.length - 1))]); // exact duplicate of an earlier row
      continue;
    }
    const person = Math.floor(r() * n * 0.9);
    const day = 1 + Math.floor(r() * 28);
    const mm = r() < 0.5 ? 11 : 10;
    const roll = r();
    let date;
    if (roll < 0.01) date = '';
    else if (roll < 0.015) date = 'tbc';
    else if (roll < 0.4) date = `2026-${mm}-${String(day).padStart(2, '0')}`;
    else if (roll < 0.7) date = `${day} ${months[mm - 10]} 2026`;
    else date = `${mm}/${day}/2026`;
    const name = `Person ${person}`;
    const email = r() < 0.03 ? '' : `person${person}@example.com`;
    rows.push(`${name},${email},${pick(jobs)},${pick(managers)},${pick(statuses)},${date},${60 + Math.floor(r() * 40)},${pick(['LinkedIn', 'Indeed', 'Referral'])}`);
  }
  return rows.join('\r\n') + '\r\n';
}

