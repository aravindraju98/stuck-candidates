import { prettyDate } from './dates.js';
import { plural } from './text.js';

// Everything that turns a manager's list into something she can send or save:
// CSV, a stand-alone HTML page, a pasteable email table, and the short email text.

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

// A cell that starts with = + - @ can run as a formula when opened in Excel.
// Names come from outside, so make such cells plain text.
export function safeCell(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

function csvField(value) {
  if (value === null || value === undefined) return '';
  const s = String(safeCell(value));
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// BOM first so Excel opens accents correctly; CRLF line ends like Excel writes.
export function toCsv(headers, rows) {
  const lines = [headers.map(csvField).join(',')];
  for (const r of rows) lines.push(r.map(csvField).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

const CSV_HEADERS = [
  'List',
  'Hiring Manager',
  'Candidate',
  'Email',
  'Job',
  'Status',
  'Why stuck',
  'Days in status',
  'Limit (days)',
  'Days over limit',
  'Urgency',
  'Next action',
  'Status date',
  'Notes',
];

function noteText(a) {
  const parts = [...a.notes];
  if (a.alsoApplied && a.alsoApplied.length) parts.push('Also applied for: ' + a.alsoApplied.join(', '));
  return parts.join(' ');
}

function csvRow(a, listName, managerName) {
  const stuck = a.verdict === 'stuck';
  return [
    listName,
    managerName,
    a.name || '(no name)',
    a.email,
    a.job,
    a.status,
    stuck ? a.why : a.problem,
    stuck ? a.days : '',
    stuck ? a.limit : '',
    stuck ? a.overdue : '',
    a.urgencyLabel,
    a.action,
    a.iso ? a.iso : a.dateRaw,
    noteText(a),
  ];
}

export function managerCsv(group) {
  const rows = [
    ...group.stuck.map((a) => csvRow(a, 'Stuck', group.name)),
    ...group.cantTell.map((a) => csvRow(a, "Can't tell", group.name)),
  ];
  return toCsv(CSV_HEADERS, rows);
}

export function allManagersCsv(report) {
  const rows = [];
  for (const g of report.managers) {
    g.stuck.forEach((a) => rows.push(csvRow(a, 'Stuck', g.name)));
    g.cantTell.forEach((a) => rows.push(csvRow(a, "Can't tell", g.name)));
  }
  return toCsv(CSV_HEADERS, rows);
}

// ---------------------------------------------------------------------------
// HTML (inline styles on purpose: email programs throw away style sheets)
// ---------------------------------------------------------------------------
const FONT = 'font-family:Segoe UI,Arial,Helvetica,sans-serif;';
const TH = `${FONT}text-align:left;font-size:12px;color:#444;background:#f1f3f5;padding:8px 10px;border-bottom:2px solid #d0d5db;`;
const TD = `${FONT}font-size:13px;color:#1b1f23;padding:8px 10px;border-bottom:1px solid #e3e6ea;vertical-align:top;`;

// Row colours (kept here so the page, the email and the downloaded file all agree).
const MILD_DAYS = 3; // up to this many days over the limit = amber, more = red
const AMBER = { text: '#b54708', tint: '#fff6e5', bar: '#f79009' };
const RED = { text: '#b42318', tint: '#fdecea', bar: '#d92d20' };

function candidateCell(a) {
  let html = `<div style="font-weight:600;">${esc(a.name || '(no name)')}</div>`;
  for (const n of a.notes) html += `<div style="color:#8a5a00;font-size:12px;margin-top:3px;">&#9888; ${esc(n)}</div>`;
  if (a.alsoApplied && a.alsoApplied.length) {
    html += `<div style="color:#555;font-size:12px;margin-top:3px;">Also applied for: ${esc(a.alsoApplied.join(', '))}</div>`;
  }
  return html;
}

// The candidate's email gets its own column. An address stays on one line so it can be read and copied whole.
function emailCell(a, style) {
  const text = a.email ? esc(a.email) : '<span style="color:#888;">no email</span>';
  return `<td style="${style}white-space:nowrap;">${text}</td>`;
}

function stuckTable(list) {
  let html = `<table style="border-collapse:collapse;width:100%;max-width:980px;${FONT}">`;
  html += `<tr><th style="${TH}">Candidate</th><th style="${TH}">Email</th><th style="${TH}">Job</th><th style="${TH}">Why they are stuck</th><th style="${TH}">Days</th><th style="${TH}">Next action</th></tr>`;
  for (const a of list) {
    // A little over the limit is amber, well over is red: the whole row is tinted so the worst cases stand out.
    const tone = a.overdue <= MILD_DAYS ? AMBER.text : RED.text;
    const tint = a.overdue <= MILD_DAYS ? AMBER.tint : RED.tint;
    const bar = a.overdue <= MILD_DAYS ? AMBER.bar : RED.bar;
    const cell = `${TD}background:${tint};`;
    html += '<tr>';
    html += `<td style="${cell}border-left:5px solid ${bar};">${candidateCell(a)}</td>`;
    html += emailCell(a, cell);
    html += `<td style="${cell}">${esc(a.job)}<div style="color:#555;font-size:12px;">${esc(a.urgencyLabel)} job</div></td>`;
    html += `<td style="${cell}"><div style="font-weight:600;">${esc(a.status)}</div><div>${esc(a.why)}</div></td>`;
    html += `<td style="${cell}white-space:nowrap;"><div style="font-weight:700;font-size:15px;color:${tone};">${a.days} days</div><div style="color:#555;font-size:12px;">limit ${a.limit}, over by ${a.overdue}</div></td>`;
    html += `<td style="${cell}">${esc(a.action)}</td>`;
    html += '</tr>';
  }
  return html + '</table>';
}

function cantTellTable(list) {
  let html = `<table style="border-collapse:collapse;width:100%;max-width:980px;${FONT}">`;
  html += `<tr><th style="${TH}">Candidate</th><th style="${TH}">Email</th><th style="${TH}">Job</th><th style="${TH}">Status</th><th style="${TH}">Problem</th></tr>`;
  for (const a of list) {
    html += '<tr>';
    html += `<td style="${TD}">${candidateCell(a)}</td>`;
    html += emailCell(a, TD);
    html += `<td style="${TD}">${esc(a.job)}</td>`;
    html += `<td style="${TD}">${esc(a.status)}</td>`;
    html += `<td style="${TD}">${esc(a.problem)}. ${esc(a.action)}.</td>`;
    html += '</tr>';
  }
  return html + '</table>';
}

// The part that is pasted into an email or placed in the saved page.
export function managerEmailHtml(group, report) {
  const n = group.stuck.length;
  let html = `<div style="${FONT}color:#1b1f23;">`;
  html += `<h2 style="${FONT}font-size:18px;margin:0 0 4px 0;">Stuck candidates: ${esc(group.name)}</h2>`;
  html += `<p style="${FONT}font-size:13px;color:#555;margin:0 0 14px 0;">As of ${esc(prettyDate(report.asOf))}. `;
  html += n
    ? `${n} ${plural(n, 'candidate is', 'candidates are')} waiting on you, most overdue first.`
    : 'Nothing is stuck. No action needed.';
  html += '</p>';
  if (n) {
    html += `<p style="${FONT}font-size:12px;color:#555;margin:0 0 10px 0;">`;
    html += `<span style="display:inline-block;width:10px;height:10px;background:${AMBER.bar};margin-right:4px;"></span>Amber: up to ${MILD_DAYS} days over the limit. `;
    html += `<span style="display:inline-block;width:10px;height:10px;background:${RED.bar};margin:0 4px 0 10px;"></span>Red: more than ${MILD_DAYS} days over.`;
    html += '</p>';
  }
  if (n) html += stuckTable(group.stuck);
  if (group.cantTell.length) {
    html += `<h3 style="${FONT}font-size:14px;margin:20px 0 4px 0;">Could not check (${group.cantTell.length})</h3>`;
    html += `<p style="${FONT}font-size:12px;color:#555;margin:0 0 8px 0;">These need a person to look at them.</p>`;
    html += cantTellTable(group.cantTell);
  }
  html += '</div>';
  return html;
}

// Plain-text twin of the table, for programs that cannot show a table.
export function managerPlainText(group, report) {
  const n = group.stuck.length;
  const out = [`Stuck candidates: ${group.name}`, `As of ${prettyDate(report.asOf)}`, ''];
  if (!n) out.push('Nothing is stuck. No action needed.');
  group.stuck.forEach((a, i) => {
    out.push(`${i + 1}. ${a.name || '(no name)'}${a.email ? ' <' + a.email + '>' : ''} - ${a.job}`);
    out.push(`   ${a.status}: ${a.why}. ${a.days} days (limit ${a.limit}, over by ${a.overdue}).`);
    out.push(`   Next: ${a.action}.`);
    a.notes.forEach((note) => out.push(`   Note: ${note}`));
  });
  if (group.cantTell.length) {
    out.push('', `Could not check (${group.cantTell.length}):`);
    group.cantTell.forEach((a) => out.push(`- ${a.name || '(no name)'} - ${a.job}: ${a.problem}.`));
  }
  return out.join('\n');
}

export function managerHtmlDocument(group, report) {
  return (
    '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">' +
    `<title>Stuck candidates: ${esc(group.name)}</title></head>` +
    '<body style="margin:24px;background:#ffffff;">' +
    managerEmailHtml(group, report) +
    '</body></html>\n'
  );
}

// ---------------------------------------------------------------------------
// Email program (mailto:). The body must stay short: many programs cut long links.
// ---------------------------------------------------------------------------
export function emailSubject(group, report) {
  const n = group.stuck.length;
  return `Stuck candidates for ${group.isUnassigned ? 'unassigned jobs' : group.name}: ${n} waiting (as of ${prettyDate(report.asOf)})`;
}

export function emailBodyText(group, report, maxEncoded = 1400) {
  const first = group.isUnassigned ? '' : group.name.split(' ')[0];
  const n = group.stuck.length;
  const head = [first ? `Hi ${first},` : 'Hi,', ''];
  if (n === 0) {
    head.push(`Nothing is stuck for you as of ${prettyDate(report.asOf)}.`);
    return head.join('\n');
  }
  head.push(`${n} ${plural(n, 'candidate is', 'candidates are')} waiting on you as of ${prettyDate(report.asOf)}. Most overdue first:`, '');
  const tail = ['', 'The full list with next actions is pasted below.'];
  const lines = [];
  let shown = 0;
  for (const a of group.stuck) {
    const line = `- ${a.name || '(no name)'} (${a.job}): ${a.status}, ${a.days} days`;
    const candidate = [...head, ...lines, line, `...and ${n - shown - 1} more`, ...tail].join('\n');
    if (encodeURIComponent(candidate).length > maxEncoded && shown > 0) break;
    lines.push(line);
    shown++;
  }
  if (shown < n) lines.push(`...and ${n - shown} more`);
  return [...head, ...lines, ...tail].join('\n');
}

export function mailtoUrl(to, subject, body) {
  return `mailto:${encodeURIComponent(to || '').replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// A list with more rows than this is too long to read in an email (stuck plus could-not-check candidates),
// so the page switches the email buttons off and offers the CSV download only.
export const EMAIL_MAX_ROWS = 10;

export function tooLongForEmail(group) {
  return group.stuck.length + group.cantTell.length > EMAIL_MAX_ROWS;
}

export function safeFileName(text) {
  return String(text || 'list').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'list';
}
