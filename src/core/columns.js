import { UserError } from './errors.js';
import { cleanText } from './text.js';

// Columns are found by their heading, never by position.
// Each field lists the headings we accept (case, spaces and punctuation ignored).
export const FIELDS = {
  name: { label: 'Candidate Name', required: true, aliases: ['candidatename', 'name', 'candidate', 'fullname', 'applicant', 'applicantname'] },
  email: { label: 'Email', required: false, aliases: ['email', 'emailaddress', 'candidateemail', 'applicantemail'] },
  job: { label: 'Job Title', required: true, aliases: ['jobtitle', 'job', 'position', 'role', 'jobname', 'positiontitle'] },
  manager: { label: 'Hiring Manager', required: true, aliases: ['hiringmanager', 'manager', 'hm', 'hiringmanagername'] },
  status: { label: 'Status', required: true, aliases: ['status', 'stage', 'currentstatus', 'applicationstatus', 'candidatestatus'] },
  date: { label: 'Status Date', required: true, aliases: ['statusdate', 'statuschangedate', 'statusupdated', 'dateofstatus', 'lastupdated', 'statuschanged'] },
  score: { label: 'Assessment Score', required: false, aliases: ['assessmentscore', 'score', 'assessmentresult'] },
};

function squash(heading) {
  return cleanText(heading).toLowerCase().replace(/[^a-z0-9]/g, '');
}

// headerCells: the first row of the file.
// Returns { index: {name: 3, ...}, unknown: ['Source'], duplicates: ['Email'], missingOptional: ['Assessment Score'] }
export function mapColumns(headerCells) {
  const index = {};
  const duplicates = [];
  const claimed = new Set();

  headerCells.forEach((raw, i) => {
    const key = squash(raw);
    if (!key) return;
    for (const [field, def] of Object.entries(FIELDS)) {
      if (def.aliases.includes(key)) {
        if (field in index) duplicates.push(cleanText(raw));
        else index[field] = i;
        claimed.add(i);
        return;
      }
    }
  });

  const missing = Object.entries(FIELDS)
    .filter(([f, def]) => def.required && !(f in index))
    .map(([, def]) => def.label);
  if (missing.length) {
    const found = headerCells.map(cleanText).filter(Boolean).join(', ') || '(none)';
    throw new UserError(
      'missing_columns',
      `The file is missing ${missing.length === 1 ? 'a required column' : 'required columns'}: ${missing.join(', ')}. ` +
        `The columns I found are: ${found}. Check that you exported the applicant list with these columns.`
    );
  }

  const unknown = [];
  headerCells.forEach((raw, i) => {
    const text = cleanText(raw);
    if (!claimed.has(i) && text) unknown.push(text);
  });

  const missingOptional = Object.entries(FIELDS)
    .filter(([f, def]) => !def.required && !(f in index))
    .map(([, def]) => def.label);

  return { index, unknown, duplicates, missingOptional };
}
