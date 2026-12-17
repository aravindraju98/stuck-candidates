// Every test CSV, with the answer worked out BY HAND from the rows (not from the tool).
// `node tests/make-fixtures.js` writes these to tests/fixtures/cases/.
// tests/cases.test.js reads the written files, runs them, and compares with `expect`.
//
// All cases are counted up to 2026-11-30 (a Monday) unless a case says otherwise.
// Standard limits: Assessment Completed 2, Interview Requested 3, everything else open 7.
// "Stuck" means MORE than the limit.

export const AS_OF = '2026-11-30';
export const HEAD = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score';

const lines = (...rows) => rows.join('\n') + '\n';
const enc = (s) => new TextEncoder().encode(s);

function isoMinus(asOf, days) {
  const [y, m, d] = asOf.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

// ---- limits copied from the definition (independent of src/core/rules.js) ----
const LIMITS = {
  urgent: { 'Assessment Completed': 1, 'Interview Requested': 2, 'Interview Scheduled': 3, 'Send Assessment': 3, 'New candidate': 3, 'Offer Sent': 3 },
  standard: { 'Assessment Completed': 2, 'Interview Requested': 3, 'Interview Scheduled': 7, 'Send Assessment': 7, 'New candidate': 7, 'Offer Sent': 7 },
  relaxed: { 'Assessment Completed': 4, 'Interview Requested': 5, 'Interview Scheduled': 10, 'Send Assessment': 10, 'New candidate': 10, 'Offer Sent': 10 },
};

// Boundary file: for every status and every urgency, one row exactly AT the limit and one a day OVER.
function boundaryCase() {
  const rows = [HEAD];
  const stuck = [];
  let n = 0;
  for (const [level, table] of Object.entries(LIMITS)) {
    const job = level[0].toUpperCase() + level.slice(1) + ' Job';
    for (const [status, limit] of Object.entries(table)) {
      for (const [tag, days] of [['at', limit], ['over', limit + 1]]) {
        const name = `${job} ${status} ${tag}`;
        n++;
        rows.push(`${name},b${n}@example.com,${job},Mike Torres,${status},${isoMinus(AS_OF, days)},`);
        if (tag === 'over') stuck.push(name);
      }
    }
  }
  return { rows, stuck, total: n };
}
const boundary = boundaryCase();

export const CASES = [
  // ------------------------------------------------------------------ normal
  {
    id: '01-normal-small',
    title: 'A clean file: three stuck, two fine, one finished',
    content: lines(
      HEAD,
      'Ann A,ann@example.com,Plumber,Mike Torres,Assessment Completed,2026-11-20,80', // 10 days > 2
      'Bob B,bob@example.com,Plumber,Mike Torres,Interview Requested,2026-11-29,', // 1 day
      'Cy C,cy@example.com,HVAC Technician,Mike Torres,Interview Scheduled,2026-11-10,', // 20 days > 7
      'Di D,di@example.com,Office Assistant,Dana Wu,New candidate,2026-11-25,', // 5 days
      'Ed E,ed@example.com,Office Assistant,Dana Wu,Offer Sent,2026-11-15,', // 15 days > 7
      'Flo F,flo@example.com,Office Assistant,Dana Wu,Rejected,2026-10-01,'
    ),
    expect: {
      ledger: { rowsIn: 6, stuck: 3, ok: 2, final: 1, cantTell: 0, mergedAway: 0 },
      stuck: { 'mike torres': ['Ann A', 'Cy C'], 'dana wu': ['Ed E'] },
      days: { 'Ann A': 10, 'Cy C': 20, 'Ed E': 15 },
      exactWarnings: [],
    },
  },
  {
    id: '02-boundaries-all-statuses-all-urgencies',
    title: 'Exactly at the limit is fine, one day over is stuck (every status, every urgency)',
    urgency: { 'urgent job': 'urgent', 'relaxed job': 'relaxed' },
    content: lines(...boundary.rows),
    expect: {
      ledger: { rowsIn: boundary.total, stuck: boundary.stuck.length, ok: boundary.total - boundary.stuck.length, final: 0, cantTell: 0, mergedAway: 0 },
      stuck: { 'mike torres': boundary.stuck },
    },
  },
  {
    id: '03-all-finished-nothing-stuck',
    title: 'Only finished candidates: nothing stuck, managers still listed',
    content: lines(
      HEAD,
      'A1,a1@example.com,Plumber,Mike Torres,Rejected,2020-01-01,',
      'A2,a2@example.com,Plumber,Mike Torres,Hired,2020-01-01,',
      'A3,a3@example.com,Plumber,Dana Wu,Withdrawn,2020-01-01,',
      'A4,a4@example.com,Plumber,Dana Wu,Declined,2020-01-01,',
      'A5,a5@example.com,Plumber,Dana Wu,Offer Accepted,,' // finished, so a missing date does not matter
    ),
    expect: {
      ledger: { rowsIn: 5, stuck: 0, ok: 0, final: 5, cantTell: 0, mergedAway: 0 },
      stuck: { 'mike torres': [], 'dana wu': [] },
      managerNames: ['Dana Wu', 'Mike Torres'],
    },
  },
  {
    id: '04-single-row',
    title: 'One row only',
    content: lines(HEAD, 'Only O,only@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'),
    expect: { ledger: { rowsIn: 1, stuck: 1, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, stuck: { 'mike torres': ['Only O'] } },
  },
  {
    id: '05-no-optional-columns',
    title: 'Email and Assessment Score columns missing',
    content: lines('Candidate Name,Job Title,Hiring Manager,Status,Status Date', 'No N,Plumber,Mike Torres,New candidate,2026-11-01', 'Two T,Plumber,Mike Torres,New candidate,2026-11-02'),
    expect: { ledger: { rowsIn: 2, stuck: 2, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, warnings: ['missing_optional'] },
  },

  // ------------------------------------------------------------------ columns
  {
    id: '10-reordered-renamed-extra-columns',
    title: 'Columns in another order, other capitals, 3 columns the tool has never seen',
    content: lines(
      'Source,Status Date,STATUS,Notes,job title,candidate name,Recruiter,hiring manager,E-Mail',
      'LinkedIn,2026-11-10,Interview Requested,called once,Plumber,Gus G,Pat P,Mike Torres,gus@example.com',
      'Indeed,2026-11-29,New candidate,,Plumber,Hal H,Pat P,Mike Torres,hal@example.com',
      'Referral,2026-11-01,Send Assessment,,HVAC Technician,Ivy I,Sam S,Dana Wu,ivy@example.com'
    ),
    expect: {
      ledger: { rowsIn: 3, stuck: 2, ok: 1, final: 0, cantTell: 0, mergedAway: 0 },
      stuck: { 'mike torres': ['Gus G'], 'dana wu': ['Ivy I'] },
      unknownColumns: ['Source', 'Notes', 'Recruiter'],
      warnings: ['unknown_columns'],
    },
  },
  {
    id: '11-duplicate-column-headings',
    title: 'The same heading twice: the first is used and the user is told',
    content: lines('Candidate Name,Email,Email,Job Title,Hiring Manager,Status,Status Date', 'Dup D,first@example.com,second@example.com,Plumber,Mike Torres,New candidate,2026-11-01'),
    expect: { ledger: { rowsIn: 1, stuck: 1, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, warnings: ['duplicate_columns'], emails: { 'Dup D': 'first@example.com' } },
  },

  // ------------------------------------------------------------------ dates
  {
    id: '20-mixed-date-formats',
    title: 'The same day (10 Nov 2026) written ten ways (11/10/2026 is month/day, US style)',
    content: lines(
      HEAD,
      'N1,n1@example.com,Plumber,Mike Torres,New candidate,2026-11-10,',
      'N2,n2@example.com,Plumber,Mike Torres,New candidate,10 Nov 2026,',
      'N3,n3@example.com,Plumber,Mike Torres,New candidate,"Nov 10, 2026",',
      'N4,n4@example.com,Plumber,Mike Torres,New candidate,10-Nov-2026,',
      'N5,n5@example.com,Plumber,Mike Torres,New candidate,11/10/2026,',
      'N6,n6@example.com,Plumber,Mike Torres,New candidate,2026/11/10,',
      'N7,n7@example.com,Plumber,Mike Torres,New candidate,2026-11-10T09:30:00Z,',
      'N8,n8@example.com,Plumber,Mike Torres,New candidate,2026-11-10 14:05,',
      'N9,n9@example.com,Plumber,Mike Torres,New candidate,46336,', // Excel day number for 10 Nov 2026
      'N10,n10@example.com,Plumber,Mike Torres,New candidate,  10 November 2026  ,',
      'Proof,proof@example.com,Plumber,Mike Torres,New candidate,11/25/2026,' // can only be month/day
    ),
    expect: {
      ledger: { rowsIn: 11, stuck: 10, ok: 1, final: 0, cantTell: 0, mergedAway: 0 },
      dates: { N1: '2026-11-10', N2: '2026-11-10', N3: '2026-11-10', N4: '2026-11-10', N5: '2026-11-10', N6: '2026-11-10', N7: '2026-11-10', N8: '2026-11-10', N9: '2026-11-10', N10: '2026-11-10', Proof: '2026-11-25' },
      noWarnings: ['bad_date', 'no_date'],
    },
  },
  {
    id: '21-day-month-dates-are-not-guessed',
    title: 'Dates are US month/day/year: 25/11/2026 cannot be, so it is reported (not turned into 25 Nov); 03/04/2026 is 4 March; 12/11/2026 is 11 December, which is in the future',
    content: lines(
      HEAD,
      'A,a@example.com,Plumber,Mike Torres,New candidate,25/11/2026,',
      'B,b@example.com,Plumber,Mike Torres,New candidate,03/04/2026,',
      'C,c@example.com,Plumber,Mike Torres,New candidate,12/11/2026,'
    ),
    expect: {
      ledger: { rowsIn: 3, stuck: 1, ok: 0, final: 0, cantTell: 2, mergedAway: 0 },
      stuck: { 'mike torres': ['B'] },
      cantTell: { 'mike torres': ['A', 'C'] },
      dates: { B: '2026-03-04', C: '2026-12-11' },
      warnings: ['bad_date'],
      problems: { A: 'could not be read as a month/day/year date', C: 'is 11 days in the future' },
      warningItemHas: { bad_date: 'looks like day/month/year' },
    },
  },
  {
    id: '22-us-dates-no-warning-needed',
    title: 'Unclear-looking dates are simply US dates: 03/04/2026 is 4 March, 05/06/2026 is 6 May, and nothing is flagged',
    content: lines(HEAD, 'A,a@example.com,Plumber,Mike Torres,New candidate,03/04/2026,', 'B,b@example.com,Plumber,Mike Torres,New candidate,05/06/2026,'),
    expect: { dates: { A: '2026-03-04', B: '2026-05-06' }, noWarnings: ['bad_date', 'no_date'], exactWarnings: [] },
  },
  {
    id: '23-day-month-next-to-month-day',
    title: 'A valid US date and a day/month date in the same file: the first is read, the second is reported',
    content: lines(HEAD, 'A,a@example.com,Plumber,Mike Torres,New candidate,11/25/2026,', 'B,b@example.com,Plumber,Mike Torres,New candidate,25/11/2026,'),
    expect: { ledger: { rowsIn: 2, stuck: 0, ok: 1, final: 0, cantTell: 1, mergedAway: 0 }, dates: { A: '2026-11-25' }, cantTell: { 'mike torres': ['B'] }, warnings: ['bad_date'] },
  },
  {
    id: '26-dots-are-not-us-style',
    title: 'Dotted dates (12.11.2026) are European, so they are refused and reported',
    content: lines(HEAD, 'A,a@example.com,Plumber,Mike Torres,New candidate,12.11.2026,'),
    expect: { ledger: { rowsIn: 1, stuck: 0, ok: 0, final: 0, cantTell: 1, mergedAway: 0 }, warnings: ['bad_date'] },
  },
  {
    id: '24-future-and-unreadable-dates',
    title: 'Dates in the future, impossible dates, words: all go to "could not check"',
    content: lines(
      HEAD,
      'Future,f@example.com,Plumber,Mike Torres,New candidate,2026-12-25,',
      'Words,w@example.com,Plumber,Mike Torres,New candidate,sometime in Nov,',
      'Feb30,x@example.com,Plumber,Mike Torres,New candidate,30 Feb 2026,',
      'Month13,y@example.com,Plumber,Mike Torres,New candidate,2026-13-01,',
      'Typo,z@example.com,Plumber,Mike Torres,New candidate,2062-11-10,',
      'Ancient,q@example.com,Plumber,Mike Torres,New candidate,1985-01-01,',
      'Today,t@example.com,Plumber,Mike Torres,New candidate,2026-11-30,'
    ),
    expect: {
      ledger: { rowsIn: 7, stuck: 0, ok: 1, final: 0, cantTell: 6, mergedAway: 0 },
      cantTell: { 'mike torres': ['Ancient', 'Feb30', 'Future', 'Month13', 'Typo', 'Words'] },
      warnings: ['bad_date'],
      problems: { Future: 'is 25 days in the future' },
    },
  },
  {
    id: '25-same-file-later-report-date',
    title: 'Same rows counted to a later day: more are stuck',
    asOf: '2026-12-10',
    content: lines(
      HEAD,
      'Early E,e@example.com,Plumber,Mike Torres,New candidate,2026-11-30,', // 10 days > 7
      'Late L,l@example.com,Plumber,Mike Torres,New candidate,2026-12-05,' // 5 days
    ),
    expect: { ledger: { rowsIn: 2, stuck: 1, ok: 1, final: 0, cantTell: 0, mergedAway: 0 }, stuck: { 'mike torres': ['Early E'] }, days: { 'Early E': 10 } },
  },

  // ------------------------------------------------------------------ blank / missing
  {
    id: '30-blank-fields',
    title: 'No name and email, no manager, no date, no status, no job, and a blank line',
    content: lines(
      HEAD,
      ',,Plumber,Mike Torres,New candidate,2026-11-01,', // no identity
      'Blank Mgr,bm@example.com,Plumber,,New candidate,2026-11-01,',
      'Blank Date,bd@example.com,Plumber,Mike Torres,New candidate,,',
      'Blank Status,bs@example.com,Plumber,Mike Torres,,2026-11-01,',
      'Blank Job,bj@example.com,,Mike Torres,New candidate,2026-11-01,',
      ',,,,,,' // a line with nothing in it
    ),
    expect: {
      ledger: { rowsIn: 5, stuck: 3, ok: 0, final: 0, cantTell: 2, mergedAway: 0 },
      stuck: { 'mike torres': ['', 'Blank Job'], '__unassigned__': ['Blank Mgr'] },
      cantTell: { 'mike torres': ['Blank Date', 'Blank Status'] },
      warnings: ['no_identity', 'no_manager', 'no_date', 'unknown_status', 'blank_lines'],
    },
  },
  {
    id: '31-placeholder-text-counts-as-blank',
    title: 'N/A, none, -, TBD and "Unassigned" typed instead of leaving a cell empty',
    content: lines(
      HEAD,
      'P1,p1@example.com,Plumber,N/A,New candidate,2026-11-01,',
      'P2,p2@example.com,Plumber,none,New candidate,2026-11-01,',
      'P3,p3@example.com,Plumber,-,New candidate,2026-11-01,',
      'P4,p4@example.com,Plumber,TBD,New candidate,2026-11-01,',
      'P5,p5@example.com,Plumber,Unassigned,New candidate,2026-11-01,',
      'P6,none,Plumber,Mike Torres,New candidate,n/a,'
    ),
    expect: {
      ledger: { rowsIn: 6, stuck: 5, ok: 0, final: 0, cantTell: 1, mergedAway: 0 },
      stuck: { '__unassigned__': ['P1', 'P2', 'P3', 'P4', 'P5'] },
      cantTell: { 'mike torres': ['P6'] },
      emails: { P6: '' },
    },
  },
  {
    id: '32-blank-lines-and-spaces-between-rows',
    title: 'Blank lines in the middle, spaces around values, a line of only commas',
    content: lines(HEAD, '', 'A,a@example.com,Plumber,Mike Torres,New candidate,2026-11-01,', '', '   ', ',,,,,,', '  B  ,  b@example.com ,  Plumber ,  Mike Torres  ,  New candidate ,  2026-11-01  ,', ''),
    expect: { ledger: { rowsIn: 2, stuck: 2, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, stuck: { 'mike torres': ['A', 'B'] }, warnings: ['blank_lines'], emails: { B: 'b@example.com' } },
  },

  // ------------------------------------------------------------------ statuses
  {
    id: '40-status-spelling-and-unknown',
    title: 'Capitals, extra spaces and aliases are understood; unknown statuses are not guessed',
    content: lines(
      HEAD,
      'Case,c@example.com,Plumber,Mike Torres,ASSESSMENT COMPLETED,2026-11-01,',
      'Spaces,s@example.com,Plumber,Mike Torres,  assessment   completed ,2026-11-01,',
      'Alias,a@example.com,Plumber,Mike Torres,Applied,2026-11-01,',
      'Phone,p@example.com,Plumber,Mike Torres,Phone Screen,2026-11-01,',
      'Hold,h@example.com,Plumber,Mike Torres,On Hold,2026-11-01,',
      'Blank,b@example.com,Plumber,Mike Torres,,2026-11-01,'
    ),
    expect: {
      ledger: { rowsIn: 6, stuck: 3, ok: 0, final: 0, cantTell: 3, mergedAway: 0 },
      stuck: { 'mike torres': ['Alias', 'Case', 'Spaces'] },
      cantTell: { 'mike torres': ['Blank', 'Hold', 'Phone'] },
      warnings: ['unknown_status'],
    },
  },
  {
    id: '41-job-title-spelling-and-urgency',
    title: 'Job titles typed differently are one job, so the Urgent setting applies to all',
    urgency: { 'hvac technician': 'urgent' },
    content: lines(
      HEAD,
      'J1,j1@example.com,HVAC Technician,Mike Torres,Interview Requested,2026-11-27,', // 3 days: stuck only if Urgent (limit 2)
      'J2,j2@example.com,hvac  technician ,Mike Torres,Interview Requested,2026-11-27,',
      'J3,j3@example.com,HVAC TECHNICIAN,Mike Torres,Interview Requested,2026-11-27,',
      'J4,j4@example.com,Plumber,Mike Torres,Interview Requested,2026-11-27,' // Standard: 3 days is not over 3
    ),
    expect: { ledger: { rowsIn: 4, stuck: 3, ok: 1, final: 0, cantTell: 0, mergedAway: 0 }, stuck: { 'mike torres': ['J1', 'J2', 'J3'] } },
  },

  // ------------------------------------------------------------------ managers
  {
    id: '50-manager-name-variants',
    title: 'Dana Wu spelled five ways is one manager',
    content: lines(
      HEAD,
      'M1,m1@example.com,Plumber,Dana Wu,New candidate,2026-11-01,',
      'M2,m2@example.com,Plumber,dana wu,New candidate,2026-11-01,',
      'M3,m3@example.com,Plumber, DANA  WU ,New candidate,2026-11-01,',
      'M4,m4@example.com,Plumber,Dana Wu,New candidate,2026-11-01,', // non-breaking space
      'M5,m5@example.com,Plumber,Dana Wu,New candidate,2026-11-01,'
    ),
    expect: { ledger: { rowsIn: 5, stuck: 5, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, managerNames: ['Dana Wu'], warnings: ['manager_variants'] },
  },
  {
    id: '51-electrician-has-no-manager',
    title: 'A whole job with no manager (as in the sample): everything goes to Unassigned',
    content: lines(
      HEAD,
      'E1,e1@example.com,Electrician,,New candidate,2026-11-01,',
      'E2,e2@example.com,Electrician,,Assessment Completed,2026-11-28,', // 2 days: fine
      'E3,e3@example.com,Electrician,,Offer Sent,2026-11-29,',
      'E4,e4@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'
    ),
    expect: { ledger: { rowsIn: 4, stuck: 2, ok: 2, final: 0, cantTell: 0, mergedAway: 0 }, stuck: { '__unassigned__': ['E1'], 'mike torres': ['E4'] }, warnings: ['no_manager'] },
  },

  // ------------------------------------------------------------------ duplicates
  {
    id: '60-duplicates-identical',
    title: 'The same row three times (different capitals, date written differently): merged to one',
    content: lines(
      HEAD,
      'Dup D,dup@example.com,Plumber,Mike Torres,Send Assessment,2026-11-12,',
      'Dup D,dup@example.com,Plumber,Mike Torres,Send Assessment,2026-11-12,',
      'Dup D,DUP@EXAMPLE.COM,Plumber,Mike Torres,Send Assessment,12 Nov 2026,',
      'Solo S,solo@example.com,Plumber,Mike Torres,New candidate,2026-11-29,'
    ),
    expect: { ledger: { rowsIn: 4, stuck: 1, ok: 1, final: 0, cantTell: 0, mergedAway: 2 }, stuck: { 'mike torres': ['Dup D'] }, days: { 'Dup D': 18 }, warnings: ['duplicate_exact'], noWarnings: ['duplicate_conflict'] },
  },
  {
    id: '61-duplicates-conflicting',
    title: 'Same person and job, rows disagree: keep the latest date, then furthest status; tell the user',
    content: lines(
      HEAD,
      'Tara T,t@example.com,HVAC Technician,Mike Torres,Offer Sent,2026-11-24,', // later row has a later date: wins, although earlier stage
      'Tara T,t@example.com,HVAC Technician,Mike Torres,New candidate,2026-11-30,',
      'Rosa R,r@example.com,Plumber,Mike Torres,Interview Scheduled,2026-11-17,',
      'Rosa R,r@example.com,Plumber,Mike Torres,New candidate,2026-11-28,',
      'Sam S,s@example.com,Plumber,Mike Torres,Assessment Completed,2026-11-20,', // same status and date, other manager
      'Sam S,s@example.com,Plumber,Dana Wu,Assessment Completed,2026-11-20,',
      'Kim K,k@example.com,Plumber,Mike Torres,New candidate,2026-11-01,', // same date: furthest status wins
      'Kim K,k@example.com,Plumber,Mike Torres,Offer Sent,2026-11-01,',
      'Lou L,l@example.com,Plumber,Mike Torres,New candidate,2026-11-01,', // one row has no date: the dated row wins
      'Lou L,l@example.com,Plumber,Mike Torres,New candidate,,'
    ),
    expect: {
      ledger: { rowsIn: 10, stuck: 3, ok: 2, final: 0, cantTell: 0, mergedAway: 5 },
      stuck: { 'mike torres': ['Kim K', 'Lou L'], 'dana wu': ['Sam S'] },
      statuses: { 'Tara T': 'New candidate', 'Rosa R': 'New candidate', 'Kim K': 'Offer Sent' },
      warnings: ['duplicate_conflict'],
      noWarnings: ['duplicate_exact'],
      warningItemCount: { duplicate_conflict: 5 },
    },
  },
  {
    id: '62-same-person-different-jobs',
    title: 'One person, three jobs: three separate answers. Same name, different email: different person',
    content: lines(
      HEAD,
      'Lena L,lena@example.com,HVAC Technician,Mike Torres,Interview Requested,2026-11-15,', // 15 > 3
      'Lena L,lena@example.com,Plumber,Mike Torres,New candidate,2026-11-28,', // 2 days
      'Lena L,lena@example.com,Electrician,,Assessment Completed,2026-11-20,', // 10 > 2, unassigned
      'Lena L,other@example.com,Plumber,Mike Torres,New candidate,2026-11-01,' // a different Lena L
    ),
    expect: {
      ledger: { rowsIn: 4, stuck: 3, ok: 1, final: 0, cantTell: 0, mergedAway: 0 },
      stuck: { 'mike torres': ['Lena L', 'Lena L'], '__unassigned__': ['Lena L'] },
      warnings: ['multi_job'],
      multiJobPeople: 1,
    },
  },
  {
    id: '63-duplicates-without-email',
    title: 'No email column values: the same name and job still counts as one application',
    content: lines(HEAD, 'Sam Lee,,HVAC Technician,Mike Torres,New candidate,2026-11-01,', 'sam  lee,,HVAC Technician,Mike Torres,New candidate,2026-11-01,', 'Sam Lee,,Plumber,Mike Torres,New candidate,2026-11-01,'),
    expect: { ledger: { rowsIn: 3, stuck: 2, ok: 0, final: 0, cantTell: 0, mergedAway: 1 } },
  },

  // ------------------------------------------------------------------ file formats
  {
    id: '70-semicolon-separated',
    title: 'Semicolon separated (common for Excel in Europe), with a comma inside a name',
    content: lines(HEAD.replaceAll(',', ';'), 'Smith, Jo;jo@example.com;Plumber;Mike Torres;New candidate;2026-11-01;'),
    expect: { delimiter: ';', ledger: { rowsIn: 1, stuck: 1, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, names: ['Smith, Jo'] },
  },
  {
    id: '71-tab-separated',
    title: 'Tab separated',
    content: lines(HEAD.replaceAll(',', '\t'), 'Tab T\ttab@example.com\tPlumber\tMike Torres\tNew candidate\t2026-11-01\t'),
    expect: { delimiter: '\t', ledger: { rowsIn: 1, stuck: 1, ok: 0, final: 0, cantTell: 0, mergedAway: 0 } },
  },
  {
    id: '72-excel-sep-line',
    title: 'Excel "sep=;" first line',
    content: 'sep=;\r\n' + lines(HEAD.replaceAll(',', ';'), 'Sep S;sep@example.com;Plumber;Mike Torres;New candidate;2026-11-01;').replaceAll('\n', '\r\n'),
    expect: { delimiter: ';', ledger: { rowsIn: 1, stuck: 1, ok: 0, final: 0, cantTell: 0, mergedAway: 0 } },
  },
  {
    id: '73-quotes-commas-and-line-breaks-in-cells',
    title: 'Quoted cells holding commas, quotes and a line break',
    content: lines(HEAD, '"Lee, Anna",anna@example.com,"Plumber ""Lead""","Mike\nTorres",New candidate,2026-11-01,"said ""call me"", twice"', 'Plain P,plain@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'),
    expect: { ledger: { rowsIn: 2, stuck: 2, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, names: ['Lee, Anna', 'Plain P'], managerNames: ['Mike Torres'], jobs: { 'Lee, Anna': 'Plumber "Lead"' } },
  },
  {
    id: '74-utf8-with-bom',
    title: 'UTF-8 with the invisible marker Excel adds',
    bytes: new Uint8Array([0xef, 0xbb, 0xbf, ...enc(lines(HEAD, 'Bom B,bom@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'))]),
    expect: { ledger: { rowsIn: 1, stuck: 1, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, encoding: 'UTF-8', names: ['Bom B'] },
  },
  {
    id: '75-windows-1252-accents',
    title: 'Old Excel export (Windows-1252): accents must survive',
    bytes: new Uint8Array([...enc(HEAD + '\nJos'), 0xe9, ...enc(' N'), 0xfa, 0xf1, ...enc('ez,jose@example.com,Plumber,Mike Torres,New candidate,2026-11-01,\nZo'), 0xeb, ...enc(' M'), 0xfc, ...enc('ller,zoe@example.com,Plumber,Mike Torres,New candidate,2026-11-01,\n')]),
    expect: { ledger: { rowsIn: 2, stuck: 2, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, encoding: 'Windows-1252', names: ['José Núñez', 'Zoë Müller'] },
  },
  {
    id: '76-utf16',
    title: 'UTF-16 (what "Unicode text" saves from Excel)',
    bytes: (() => {
      const text = lines(HEAD, 'Wide W,wide@example.com,Plumber,Mike Torres,New candidate,2026-11-01,');
      const out = new Uint8Array(2 + text.length * 2);
      out[0] = 0xff;
      out[1] = 0xfe;
      for (let i = 0; i < text.length; i++) out[2 + i * 2] = text.charCodeAt(i);
      return out;
    })(),
    expect: { ledger: { rowsIn: 1, stuck: 1, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, encoding: 'UTF-16', names: ['Wide W'] },
  },
  {
    id: '77-mixed-line-endings',
    title: 'Windows, old Mac and Unix line endings in one file',
    content: HEAD + '\r\n' + 'A,a@example.com,Plumber,Mike Torres,New candidate,2026-11-01,\r' + 'B,b@example.com,Plumber,Mike Torres,New candidate,2026-11-01,\n' + 'C,c@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
    expect: { ledger: { rowsIn: 3, stuck: 3, ok: 0, final: 0, cantTell: 0, mergedAway: 0 } },
  },
  {
    id: '78-unicode-names',
    title: 'Accents, Chinese characters, an apostrophe and an emoji',
    content: lines(
      HEAD,
      'Zoë Müller,z@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
      '李雷,li@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
      "Ciara O'Brien,c@example.com,Plumber,Mike Torres,New candidate,2026-11-01,",
      'Sam \u{1F600},s@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'
    ),
    expect: { ledger: { rowsIn: 4, stuck: 4, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, names: ['Zoë Müller', '李雷', "Ciara O'Brien", 'Sam \u{1F600}'] },
  },
  {
    id: '79-ragged-rows',
    title: 'Rows shorter or longer than the heading row',
    content: lines(HEAD, 'Short S,short@example.com,Plumber', 'Long L,long@example.com,Plumber,Mike Torres,New candidate,2026-11-01,,extra,cells', 'Name Only', 'Fine F,fine@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'),
    expect: { ledger: { rowsIn: 4, stuck: 2, ok: 0, final: 0, cantTell: 2, mergedAway: 0 }, stuck: { 'mike torres': ['Fine F', 'Long L'] }, warnings: ['wide_row'] },
  },

  // ------------------------------------------------------------------ hostile text
  {
    id: '80-spreadsheet-formulas-in-names',
    title: 'Names that start with = + - @ must not become formulas in the downloaded CSV',
    content: lines(
      HEAD,
      '"=HYPERLINK(""http://evil.example"",""click"")",f1@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
      '+1+1,f2@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
      '-2+3,f3@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
      '@SUM(A1),f4@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'
    ),
    expect: { ledger: { rowsIn: 4, stuck: 4, ok: 0, final: 0, cantTell: 0, mergedAway: 0 } },
  },
  {
    id: '81-html-in-names',
    title: 'Names containing HTML must be shown as text, never run',
    content: lines(
      HEAD,
      '<script>alert(1)</script>,h1@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
      '<img src=x onerror=alert(1)>,h2@example.com,Plumber,Mike Torres,New candidate,2026-11-01,',
      '"""><b>bold</b>",h3@example.com,Plumber,Mike Torres,New candidate,2026-11-01,'
    ),
    expect: { ledger: { rowsIn: 3, stuck: 3, ok: 0, final: 0, cantTell: 0, mergedAway: 0 }, htmlNotContains: ['<script', '<img', '<b>bold'] },
  },

  // ------------------------------------------------------------------ files the tool must refuse
  { id: '90-error-empty-file', title: 'Zero bytes', bytes: new Uint8Array(0), expect: { error: 'empty' } },
  { id: '91-error-whitespace-only', title: 'Only blank lines and spaces', content: '   \n\n  \n', expect: { error: 'empty' } },
  { id: '92-error-header-only', title: 'Headings but no applicants', content: HEAD + '\n', expect: { error: 'no_rows' } },
  { id: '93-error-missing-required-column', title: 'No Hiring Manager column', content: lines('Candidate Name,Job Title,Status,Status Date', 'A,Plumber,New candidate,2026-11-01'), expect: { error: 'missing_columns', messageHas: 'Hiring Manager' } },
  { id: '94-error-several-columns-missing', title: 'Only two columns', content: lines('Candidate Name,Status', 'A,New candidate'), expect: { error: 'missing_columns', messageHas: 'Job Title' } },
  { id: '95-error-excel-file.xlsx', title: 'A real-looking .xlsx (zip header)', bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00, 0x08, 0x00]), expect: { error: 'excel', messageHas: 'Save As' } },
  { id: '96-error-old-excel-file.xls', title: 'An old .xls header', bytes: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), expect: { error: 'excel' } },
  { id: '97-error-pdf', title: 'A PDF', bytes: enc('%PDF-1.7\n1 0 obj\n'), expect: { error: 'pdf' } },
  { id: '98-error-binary', title: 'Binary data', bytes: new Uint8Array([65, 66, 67, 0, 1, 2, 3, 68]), expect: { error: 'binary' } },
];

export function caseFileName(c) {
  return c.id.includes('.') ? c.id : c.id + '.csv';
}

export function caseBytes(c) {
  return c.bytes ? c.bytes : enc(c.content);
}
