// Made-up applicants for the "Try it" button and for `npm run demo`. No real people.
// Counted up to 2026-11-30 (standard urgency) it gives: 26 rows = 13 stuck + 7 on track + 2 finished
// + 2 could not check + 2 merged duplicates. Worked out by hand; tests/core.test.js checks it.
export const DEMO_AS_OF = '2026-11-30';

export const DEMO_CSV = [
  'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score',
  'Noah Baker,noah.baker@example.com,Plumber,Jordan Reyes,Assessment Completed,2026-11-20,78',
  'Priya Shah,priya.shah@example.com,Plumber,Jordan Reyes,Interview Requested,18 Nov 2026,',
  'Luis Ortega,luis.ortega@example.com,HVAC Technician,Jordan Reyes,Interview Scheduled,11/10/2026,85',
  'Maya Chen,maya.chen@example.com,HVAC Technician,Jordan Reyes,Send Assessment,2026-11-27,',
  'Owen Price,owen.price@example.com,Plumber,Jordan Reyes,New candidate,2026-11-28,90',
  'Tess Romero,tess.romero@example.com,Plumber,Jordan Reyes,Offer Sent,2026-11-12,88',
  'Ian Foster,ian.foster@example.com,HVAC Technician,Jordan Reyes,Rejected,2026-11-05,60',
  'Zara Quinn,zara.quinn@example.com,Plumber,Jordan Reyes,Interview Requested,,70',
  'Hugo Park,hugo.park@example.com,Office Assistant,Casey Nguyen,Assessment Completed,25 Nov 2026,92',
  'Elena Vega,elena.vega@example.com,Office Assistant,Casey Nguyen,Send Assessment,11/14/2026,',
  'Ravi Menon,ravi.menon@example.com,Customer Service Rep,Casey Nguyen,Interview Requested,2026-11-26,81',
  'Sofia Lind,sofia.lind@example.com,Customer Service Rep,Casey Nguyen,New candidate,2026-11-30,',
  'Theo Walsh,theo.walsh@example.com,Office Assistant,Casey Nguyen,Interview Scheduled,2026-11-24,74',
  'Amara Okoye,amara.okoye@example.com,Customer Service Rep,Casey Nguyen,Offer Sent,2026-11-29,95',
  'Bruno Silva,bruno.silva@example.com,Office Assistant,Casey Nguyen,Hired,2026-11-08,89',
  'Nina Frost,nina.frost@example.com,Electrician,,Assessment Completed,2026-11-21,83',
  'Kofi Mensah,kofi.mensah@example.com,Electrician,,New candidate,2026-11-09,',
  'Lila Hart,lila.hart@example.com,Electrician,,Interview Scheduled,2026-11-28,77',
  'Jonas Weber,jonas.weber@example.com,Plumber,Jordan Reyes,Send Assessment,2026-11-13,',
  'Jonas Weber,jonas.weber@example.com,Plumber,Jordan Reyes,Send Assessment,13 Nov 2026,',
  'Mei Tanaka,mei.tanaka@example.com,HVAC Technician,Jordan Reyes,Offer Sent,2026-11-18,',
  'Mei Tanaka,mei.tanaka@example.com,HVAC Technician,Jordan Reyes,New candidate,2026-11-29,',
  'Dario Costa,dario.costa@example.com,Plumber,Jordan Reyes,New candidate,2026-11-02,',
  'Dario Costa,dario.costa@example.com,Customer Service Rep,Casey Nguyen,Interview Requested,2026-11-20,',
  'Ada Pierce,ada.pierce@example.com,Office Assistant,Casey Nguyen,Assessment Completed,12 Nov 2026,',
  'Felix Grant,felix.grant@example.com,Customer Service Rep,Casey Nguyen,Phone Screen,2026-11-15,',
].join('\n') + '\n';
