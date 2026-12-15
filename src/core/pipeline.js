import { UserError } from './errors.js';
import { cleanText, keyOf, isBlankLike, plural } from './text.js';
import { decodeBytes } from './input.js';
import { parseCsv, delimiterName } from './csv.js';
import { mapColumns } from './columns.js';
import { inferOrder, parseDate, daysBetween, prettyDate } from './dates.js';
import { findRule, limitFor, DEFAULT_URGENCY, normalizeUrgency, URGENCY_LABELS } from './rules.js';

export const UNASSIGNED_KEY = '__unassigned__';
export const UNASSIGNED_NAME = 'Unassigned (no hiring manager)';

// ---------------------------------------------------------------------------
// Warnings: one entry per kind of problem, with the affected rows listed under it.
// ---------------------------------------------------------------------------
class Warnings {
  constructor() {
    this.map = new Map();
  }
  add(code, level, title, row, text) {
    let w = this.map.get(code);
    if (!w) {
      w = { code, level, title, items: [] };
      this.map.set(code, w);
    }
    w.items.push({ row, text: text || '' });
  }
  list() {
    return [...this.map.values()].map((w) => ({ ...w, items: w.items.filter((i) => i.text !== '') }));
  }
}

// ---------------------------------------------------------------------------
// STEP 1: read the file and clean it. Does not depend on today's date or on urgency.
// ---------------------------------------------------------------------------
export function prepareBytes(bytes) {
  const { text, encoding } = decodeBytes(bytes);
  return prepare(text, { encoding });
}

export function prepare(text, options = {}) {
  const warnings = new Warnings();
  const parsed = parseCsv(text);
  const records = parsed.records;

  if (records.length === 0) {
    throw new UserError('empty', 'The file has no text in it. Export the applicants from Discovered again and check the file has rows.');
  }
  const header = records[0];
  const cols = mapColumns(header.cells);
  const dataRecords = records.slice(1);
  if (dataRecords.length === 0) {
    throw new UserError('no_rows', 'The file has column headings but no applicants. Nothing to check. Export the applicants again and make sure the date range is right.');
  }

  if (parsed.unterminatedQuote) {
    warnings.add('bad_quote', 'warn', 'A quotation mark was never closed, so the last rows may be merged together', null, 'Check the end of the file.');
  }
  if (parsed.blankLines > 0) {
    warnings.add('blank_lines', 'info', `Skipped ${parsed.blankLines} completely blank ${plural(parsed.blankLines, 'line')}`, null, 'Lines with nothing in them are not candidates.');
  }
  if (cols.unknown.length) {
    warnings.add('unknown_columns', 'info', `Ignored ${cols.unknown.length} ${plural(cols.unknown.length, 'column')} I do not use`, null, cols.unknown.join(', '));
  }
  cols.duplicates.forEach((h) =>
    warnings.add('duplicate_columns', 'warn', 'A column heading appears twice; the first one was used', null, h)
  );
  if (cols.missingOptional.length) {
    warnings.add('missing_optional', 'info', 'Optional columns not in this file', null, cols.missingOptional.join(', '));
  }

  const ix = cols.index;
  const cell = (cells, field) => (field in ix && ix[field] < cells.length ? cleanText(cells[ix[field]]) : '');

  // Decide month/day or day/month from the whole file before reading any single date.
  const rawDates = dataRecords.map((r) => cell(r.cells, 'date'));
  const order = inferOrder(rawDates);

  const width = header.cells.length;
  const rows = [];
  for (const rec of dataRecords) {
    const c = rec.cells;
    if (c.length > width && c.slice(width).some((x) => x.trim() !== '')) {
      warnings.add('wide_row', 'warn', 'Rows with more cells than the heading row (extra cells ignored)', rec.line, `row ${rec.line}`);
    }
    const dateRaw = cell(c, 'date');
    const statusRaw = cell(c, 'status');
    const managerRaw = cell(c, 'manager');
    const row = {
      line: rec.line,
      name: cell(c, 'name'),
      email: cell(c, 'email'),
      job: cell(c, 'job'),
      managerRaw: isBlankLike(managerRaw) || /^unassigned$/i.test(managerRaw) ? '' : managerRaw,
      statusRaw,
      rule: findRule(statusRaw),
      dateRaw: isBlankLike(dateRaw) ? '' : dateRaw,
      iso: null,
      dateProblem: null, // 'blank' | 'unreadable'
      score: cell(c, 'score'),
    };
    if (isBlankLike(row.email)) row.email = '';
    if (isBlankLike(row.job)) row.job = '';

    if (!row.dateRaw) {
      row.dateProblem = 'blank';
    } else {
      const d = parseDate(row.dateRaw, order.order);
      if (d.error) {
        row.dateProblem = 'unreadable';
      } else {
        row.iso = d.iso;
        if (d.ambiguous) row.ambiguousDate = true;
      }
    }
    rows.push(row);
  }

  // ----- warnings that explain the dates -----
  const orderLabel = order.order === 'MDY' ? 'month/day/year (US)' : 'day/month/year';
  if (order.proofMDY && order.proofDMY) {
    warnings.add('date_conflict', 'warn', 'Dates in the file disagree about month/day versus day/month', null, `Some dates only work as month/day and others only as day/month. Used ${orderLabel} where it was unclear.`);
  }
  const ambiguousRows = rows.filter((r) => r.ambiguousDate);
  if (ambiguousRows.length) {
    const why = order.assumed
      ? `No date in the file proves the order, so I assumed ${orderLabel}.`
      : `Read as ${orderLabel}, because other dates in the file only work that way.`;
    warnings.add(
      'ambiguous_dates',
      'info',
      `${ambiguousRows.length} ${plural(ambiguousRows.length, 'date')} could be read two ways. ${why}`,
      null,
      ''
    );
    ambiguousRows.forEach((r) => warnings.add('ambiguous_dates', 'info', '', r.line, `row ${r.line}: ${r.dateRaw}`));
  }

  // ----- blank / unreadable / unknown -----
  for (const r of rows) {
    if (r.dateProblem === 'blank') warnings.add('no_date', 'warn', 'Rows with no status date (cannot tell how long they have waited)', r.line, `row ${r.line}: ${r.name || r.email || '(no name)'}`);
    if (r.dateProblem === 'unreadable') warnings.add('bad_date', 'warn', 'Rows with a date I could not read', r.line, `row ${r.line}: "${r.dateRaw}"`);
    if (!r.managerRaw) warnings.add('no_manager', 'warn', 'Rows with no hiring manager (listed under Unassigned)', r.line, `row ${r.line}: ${r.name || r.email || '(no name)'}, ${r.job || 'no job'}`);
    if (!r.rule) warnings.add('unknown_status', 'warn', 'Rows with a status I do not recognise', r.line, `row ${r.line}: "${r.statusRaw || '(blank)'}"`);
    if (!r.name && !r.email) warnings.add('no_identity', 'warn', 'Rows with no candidate name or email', r.line, `row ${r.line}`);
  }

  // ----- manager names: "Jordan Reyes", "jordan  reyes" are the same person -----
  const spellings = new Map(); // key -> Map(spelling -> count)
  for (const r of rows) {
    if (!r.managerRaw) continue;
    const k = keyOf(r.managerRaw);
    if (!spellings.has(k)) spellings.set(k, new Map());
    const m = spellings.get(k);
    m.set(r.managerRaw, (m.get(r.managerRaw) || 0) + 1);
  }
  const managerNames = new Map();
  for (const [k, m] of spellings) {
    const best = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    managerNames.set(k, best);
    if (m.size > 1) warnings.add('manager_variants', 'info', 'Manager names spelled in more than one way (treated as one person)', null, [...m.keys()].join(' / '));
  }
  for (const r of rows) {
    r.managerKey = r.managerRaw ? keyOf(r.managerRaw) : UNASSIGNED_KEY;
    r.managerName = r.managerRaw ? managerNames.get(r.managerKey) : UNASSIGNED_NAME;
  }

  // ----- duplicates -----
  const { apps, merged } = resolveDuplicates(rows, warnings);

  // ----- same person, more than one job -----
  const byPerson = new Map();
  for (const a of apps) {
    const pk = personKey(a);
    if (!byPerson.has(pk)) byPerson.set(pk, []);
    byPerson.get(pk).push(a);
  }
  let multiJob = 0;
  for (const list of byPerson.values()) {
    if (list.length < 2) continue;
    multiJob++;
    for (const a of list) {
      const others = list.filter((o) => o !== a).map((o) => o.job || '(no job)');
      a.alsoApplied = others;
    }
    warnings.add('multi_job', 'info', 'People who applied for more than one job (each application is checked on its own)', null, `${list[0].name || list[0].email}: ${list.map((o) => o.job || '(no job)').join(', ')}`);
  }

  return {
    meta: {
      fileName: options.fileName || '',
      encoding: options.encoding || 'UTF-8',
      delimiter: parsed.delimiter,
      delimiterName: delimiterName(parsed.delimiter),
      rowsIn: rows.length,
      columnsUsed: Object.keys(ix),
      unknownColumns: cols.unknown,
      dateOrder: order,
      multiJobPeople: multiJob,
    },
    apps,
    merged,
    warnings: warnings.list(),
  };
}

function personKey(r) {
  return r.email ? 'e:' + keyOf(r.email) : 'n:' + keyOf(r.name);
}

function appKey(r) {
  return personKey(r) + '|' + keyOf(r.job);
}

// Same person + same job = one application. Keep the latest; say what was merged.
function resolveDuplicates(rows, warnings) {
  const groups = new Map();
  for (const r of rows) {
    // No name and no email: nothing to match on, treat every row as its own application.
    const k = !r.email && !r.name ? 'row:' + r.line : appKey(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }

  const apps = [];
  const merged = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      apps.push(toApp(group[0], []));
      continue;
    }
    // Winner: latest date; on a tie, furthest along in the process; then the later row.
    const sorted = [...group].sort((a, b) => {
      const da = a.iso || '';
      const db = b.iso || '';
      if (da !== db) return da < db ? 1 : -1;
      const oa = a.rule ? a.rule.order : -1;
      const ob = b.rule ? b.rule.order : -1;
      if (oa !== ob) return ob - oa;
      return b.line - a.line;
    });
    const winner = sorted[0];
    const losers = sorted.slice(1);
    const notes = [];
    for (const l of losers) {
      const same = keyOf(l.statusRaw) === keyOf(winner.statusRaw) && l.iso === winner.iso && l.managerKey === winner.managerKey;
      merged.push({ line: l.line, keptLine: winner.line, identical: same });
      if (same) {
        warnings.add('duplicate_exact', 'info', 'Identical duplicate rows (merged into one)', l.line, `row ${l.line} is the same as row ${winner.line}: ${winner.name || winner.email}, ${winner.job}`);
      } else {
        const what = `${l.statusRaw || '(no status)'}${l.iso ? ' on ' + prettyDate(l.iso) : l.dateRaw ? ' on "' + l.dateRaw + '"' : ' (no date)'}`;
        notes.push(`Row ${l.line} also lists this application as ${what}. Check which is right.`);
        warnings.add('duplicate_conflict', 'warn', 'Same person and job listed with different details (kept the latest, please check)', l.line, `${winner.name || winner.email}, ${winner.job}: row ${winner.line} (${winner.statusRaw} ${winner.iso ? prettyDate(winner.iso) : 'no date'}) kept; row ${l.line} (${what}) merged into it`);
      }
    }
    apps.push(toApp(winner, notes, group.map((g) => g.line)));
  }
  apps.sort((a, b) => a.line - b.line);
  return { apps, merged };
}

function toApp(r, notes, lines) {
  return {
    line: r.line,
    lines: lines || [r.line],
    name: r.name,
    email: r.email,
    job: r.job,
    jobKey: keyOf(r.job),
    managerKey: r.managerKey,
    managerName: r.managerName,
    statusRaw: r.statusRaw,
    rule: r.rule,
    dateRaw: r.dateRaw,
    iso: r.iso,
    dateProblem: r.dateProblem,
    score: r.score,
    notes,
    alsoApplied: [],
  };
}

// ---------------------------------------------------------------------------
// STEP 2: decide who is stuck. Re-run whenever the as-of date or a job's urgency changes.
// options: { asOf: 'YYYY-MM-DD', urgency: { 'hvac technician': 'urgent', ... } }
// ---------------------------------------------------------------------------
export function evaluate(prepared, options) {
  const asOf = options.asOf;
  const urgencyByJob = options.urgency || {};

  const results = prepared.apps.map((a) => judge(a, asOf, urgencyByJob));

  const groups = new Map();
  const getGroup = (a) => {
    if (!groups.has(a.managerKey)) {
      groups.set(a.managerKey, {
        key: a.managerKey,
        name: a.managerName,
        isUnassigned: a.managerKey === UNASSIGNED_KEY,
        stuck: [],
        cantTell: [],
        okCount: 0,
        finalCount: 0,
        total: 0,
      });
    }
    return groups.get(a.managerKey);
  };
  const counts = { stuck: 0, ok: 0, final: 0, cantTell: 0 };
  for (const r of results) {
    const g = getGroup(r);
    g.total++;
    if (r.verdict === 'stuck') {
      g.stuck.push(r);
      counts.stuck++;
    } else if (r.verdict === 'cant_tell') {
      g.cantTell.push(r);
      counts.cantTell++;
    } else if (r.verdict === 'final') {
      g.finalCount++;
      counts.final++;
    } else {
      g.okCount++;
      counts.ok++;
    }
  }
  const byName = (a, b) => (a.name || a.email).localeCompare(b.name || b.email);
  for (const g of groups.values()) {
    g.stuck.sort((a, b) => b.overdue - a.overdue || b.days - a.days || byName(a, b));
    g.cantTell.sort(byName);
  }
  // Most stuck first; Unassigned always last so it is not mistaken for a person.
  const managers = [...groups.values()].sort((a, b) => {
    if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
    return b.stuck.length - a.stuck.length || a.name.localeCompare(b.name);
  });

  const jobs = new Map();
  for (const a of prepared.apps) {
    if (!a.job) continue;
    if (!jobs.has(a.jobKey)) jobs.set(a.jobKey, { key: a.jobKey, name: a.job, count: 0 });
    jobs.get(a.jobKey).count++;
  }

  const mergedAway = prepared.merged.length;
  const accounted = counts.stuck + counts.ok + counts.final + counts.cantTell + mergedAway;
  const ledger = {
    rowsIn: prepared.meta.rowsIn,
    ...counts,
    mergedAway,
    accounted,
    balanced: accounted === prepared.meta.rowsIn,
  };

  return {
    asOf,
    managers,
    jobs: [...jobs.values()].sort((a, b) => a.name.localeCompare(b.name)),
    ledger,
  };
}

function judge(a, asOf, urgencyByJob) {
  const urgency = normalizeUrgency(urgencyByJob[a.jobKey]) || DEFAULT_URGENCY;
  const out = {
    ...a,
    urgency,
    urgencyLabel: URGENCY_LABELS[urgency],
    status: a.rule ? a.rule.name : a.statusRaw || '(blank)',
    days: null,
    limit: null,
    overdue: null,
    verdict: 'ok',
    why: '',
    action: '',
    problem: '',
  };

  if (!a.rule) {
    out.verdict = 'cant_tell';
    out.problem = `Status "${a.statusRaw || '(blank)'}" is not one I know`;
    out.action = 'Check this candidate by hand';
    return out;
  }
  if (a.rule.final) {
    out.verdict = 'final';
    return out;
  }
  if (!a.iso) {
    out.verdict = 'cant_tell';
    out.problem = a.dateProblem === 'unreadable' ? `Status date "${a.dateRaw}" could not be read` : 'No status date';
    out.action = 'Check the date in Discovered, then re-export';
    out.why = a.rule.reason;
    return out;
  }
  const days = daysBetween(a.iso, asOf);
  out.days = days;
  if (days < 0) {
    out.verdict = 'cant_tell';
    out.problem = `Status date (${prettyDate(a.iso)}) is after the report date`;
    out.action = 'Check the date in Discovered, or change the "as of" date';
    out.why = a.rule.reason;
    return out;
  }
  const limit = limitFor(a.rule, urgency);
  out.limit = limit;
  out.overdue = days - limit;
  out.why = a.rule.reason;
  out.action = a.rule.action;
  out.verdict = days > limit ? 'stuck' : 'ok';
  return out;
}

// Convenience for the command line and tests: bytes in, report out.
export function run(bytes, options) {
  const prepared = prepareBytes(bytes);
  return { prepared, report: evaluate(prepared, options) };
}
