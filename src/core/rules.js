import { keyOf } from './text.js';

// THE RULES. This is the one place that says what "stuck" means.
// A new customer with different rules changes this table, not the engine.

export const URGENCIES = ['urgent', 'standard', 'relaxed'];
export const DEFAULT_URGENCY = 'standard';

export const URGENCY_LABELS = { urgent: 'Urgent', standard: 'Standard', relaxed: 'Relaxed' };

// Order matters: later in the list = further along the hiring process.
// limits = days allowed in this status before the candidate counts as stuck.
export const STATUS_RULES = [
  {
    name: 'New candidate',
    aliases: ['new candidate', 'new', 'applied', 'new applicant'],
    limits: { urgent: 3, standard: 7, relaxed: 10 },
    reason: 'Application not reviewed',
    action: 'Review it, then move it forward or reject',
  },
  {
    name: 'Send Assessment',
    aliases: ['send assessment', 'assessment to send'],
    limits: { urgent: 3, standard: 7, relaxed: 10 },
    reason: 'Assessment still pending',
    action: 'Send it, or nudge the candidate to finish',
  },
  {
    name: 'Assessment Completed',
    aliases: ['assessment completed', 'assessment complete', 'completed assessment'],
    limits: { urgent: 1, standard: 2, relaxed: 4 },
    reason: 'Finished the assessment and nobody has followed up',
    action: 'Review the score and call the candidate',
  },
  {
    name: 'Interview Requested',
    aliases: ['interview requested', 'interview invited', 'invited to interview'],
    limits: { urgent: 2, standard: 3, relaxed: 5 },
    reason: 'Invited to interview but never booked',
    action: 'Send a reminder or call to book a time',
  },
  {
    name: 'Interview Scheduled',
    aliases: ['interview scheduled', 'interview booked'],
    limits: { urgent: 3, standard: 7, relaxed: 10 },
    reason: 'No outcome recorded after the interview was booked',
    action: 'Record the result, or reschedule',
  },
  {
    name: 'Offer Sent',
    aliases: ['offer sent', 'offer extended'],
    limits: { urgent: 3, standard: 7, relaxed: 10 },
    reason: 'No answer to the offer',
    action: 'Follow up on the offer',
  },
  // Finished: never stuck.
  { name: 'Rejected', aliases: ['rejected', 'declined', 'not selected'], final: true },
  { name: 'Hired', aliases: ['hired', 'accepted', 'offer accepted'], final: true },
  { name: 'Withdrawn', aliases: ['withdrawn', 'candidate withdrew'], final: true },
];

const BY_ALIAS = new Map();
STATUS_RULES.forEach((rule, i) => {
  rule.order = i;
  rule.aliases.forEach((a) => BY_ALIAS.set(a, rule));
});

// Returns the rule for a status as typed in the file, or null if we have never seen it.
export function findRule(rawStatus) {
  return BY_ALIAS.get(keyOf(rawStatus)) || null;
}

export function normalizeUrgency(value) {
  const v = keyOf(value);
  return URGENCIES.includes(v) ? v : null;
}

export function limitFor(rule, urgency) {
  if (!rule || rule.final) return null;
  return rule.limits[urgency] ?? rule.limits[DEFAULT_URGENCY];
}
