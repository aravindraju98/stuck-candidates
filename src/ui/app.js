// The screen. All the thinking happens in the core files; this only shows the result.
// (The build joins the core files and this one into a single HTML page.)

const SAMPLE_CSV = __SAMPLE_CSV__;
const SAMPLE_AS_OF = '2026-11-30';

const memoryStore = (() => {
  const data = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
})();
let store = memoryStore;
try {
  if (window.localStorage) {
    window.localStorage.setItem('stuck-candidates:test', '1');
    window.localStorage.removeItem('stuck-candidates:test');
    store = window.localStorage;
  }
} catch (e) {
  store = memoryStore; // the browser will not let a saved page remember things
}

const state = {
  fileName: '',
  prepared: null,
  report: null,
  asOf: todayIso(),
  settings: loadSettings(store),
  selected: null,
  error: null,
  toast: '',
  notesOpen: false,
  jobsOpen: false,
  checksOpen: false,
  sent: {}, // managers she has finished with this session (not saved)
  stepFor: null,
  stepOk: true,
  canRemember: store !== memoryStore,
};

// ---------- tiny DOM helper ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v; // only ever used with text that already went through esc()
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  const add = (kid) => {
    if (kid === null || kid === undefined || kid === false) return;
    if (Array.isArray(kid)) kid.forEach(add);
    else el.appendChild(kid.nodeType ? kid : document.createTextNode(String(kid)));
  };
  kids.forEach(add);
  return el;
}

let toastTimer = null;
function toast(message) {
  state.toast = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    state.toast = '';
    const t = document.querySelector('.toast');
    if (t) t.remove();
  }, 7000);
  const old = document.querySelector('.toast');
  if (old) old.remove();
  document.body.appendChild(h('div', { class: 'toast', role: 'status' }, message));
}

// ---------- loading a file ----------
function loadBytes(bytes, fileName, asOfOverride) {
  try {
    const prepared = prepareBytes(bytes);
    prepared.meta.fileName = fileName;
    state.prepared = prepared;
    state.fileName = fileName;
    if (asOfOverride) state.asOf = asOfOverride;
    state.error = null;
    state.sent = {};
    state.stepFor = null;
    recompute();
    const first = state.report.managers.find((m) => m.stuck.length) || state.report.managers[0];
    state.selected = first ? first.key : null;
  } catch (e) {
    state.prepared = null;
    state.report = null;
    state.error =
      e instanceof UserError
        ? e.message
        : 'Something unexpected went wrong while reading this file (' + (e && e.message ? e.message : e) + '). Nothing was changed. Try exporting the file again.';
  }
  render();
}

function loadFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onerror = () => {
    state.error = 'The browser could not open that file. Try copying it to your desktop and choosing it again.';
    render();
  };
  reader.onload = () => loadBytes(new Uint8Array(reader.result), file.name);
  reader.readAsArrayBuffer(file);
}

function recompute() {
  state.report = evaluate(state.prepared, { asOf: state.asOf, urgency: state.settings.urgency });
}

function persist() {
  if (!saveSettings(store, state.settings) && state.canRemember) {
    state.canRemember = false;
    toast('This browser would not save your settings. Use "Save settings to a file" so you do not have to type them again.');
  }
}

// ---------- downloads and clipboard ----------
function download(fileName, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: fileName });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function copyRich(html, text) {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
      return true;
    }
  } catch (e) {
    /* fall through to the older way */
  }
  const box = h('div', { contenteditable: 'true', style: 'position:fixed;left:-9999px;top:0;', html });
  document.body.appendChild(box);
  const range = document.createRange();
  range.selectNodeContents(box);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (e) {
    ok = false;
  }
  sel.removeAllRanges();
  box.remove();
  return ok;
}

function currentGroup() {
  return state.report.managers.find((m) => m.key === state.selected) || null;
}

function fileBase(group) {
  return `stuck-candidates-${safeFileName(group.name)}-${state.report.asOf}`;
}

// ---------- screens ----------
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

function render(opts = {}) {
  const app = document.getElementById('app');
  const active = document.activeElement;
  const focusKey = opts.focus || (active && active.getAttribute ? active.getAttribute('data-focus') : null);
  const scrollY = window.scrollY;
  app.textContent = '';
  app.appendChild(state.report ? reportScreen() : startScreen());
  if (state.toast) app.appendChild(h('div', { class: 'toast', role: 'status' }, state.toast));
  window.scrollTo(0, opts.resetScroll ? 0 : scrollY);
  if (focusKey) {
    const again = app.querySelector('[data-focus="' + focusKey.replace(/"/g, '\\"') + '"]');
    if (again) again.focus({ preventScroll: true });
  }
}

// Dropping a file anywhere on the page works, on any screen.
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  dragDepth++;
  document.body.classList.add('dragging');
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) document.body.classList.remove('dragging');
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault(); // otherwise the browser opens the file and leaves this page
  dragDepth = 0;
  document.body.classList.remove('dragging');
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
});

function startScreen() {
  const input = h('input', {
    type: 'file',
    accept: '.csv,.txt,text/csv',
    hidden: true,
    id: 'pick',
    onchange: (e) => loadFile(e.target.files[0]),
  });
  const choose = () => input.click();
  const drop = h(
    'div',
    {
      class: 'drop',
      role: 'button',
      tabindex: '0',
      'aria-label': 'Choose the CSV export, or drop it here',
      onclick: (e) => {
        if (e.target.tagName !== 'BUTTON') choose();
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          choose();
        }
      },
    },
    h('div', { class: 'big' }, 'Drop this week’s export here'),
    h('div', { class: 'or' }, 'or'),
    h('button', { class: 'btn primary', type: 'button', onclick: choose }, 'Choose the CSV file'),
    input
  );
  return h(
    'div',
    { class: 'start' },
    h('h1', {}, 'Stuck Candidates'),
    h('p', { class: 'lead' }, 'Drop in the weekly applicant export. You get each hiring manager’s list of candidates who are waiting too long, with what to do next.'),
    drop,
    state.error ? h('div', { class: 'error', role: 'alert' }, h('strong', {}, 'I could not use that file'), state.error) : null,
    h('p', { class: 'privacy' }, '🔒 Your file stays on this computer. This page has no connection to the internet and never sends anything.'),
    h(
      'ol',
      { class: 'steps' },
      h('li', {}, 'Export the applicants from Discovered as a CSV file.'),
      h('li', {}, 'Drop it above and pick a hiring manager on the left.'),
      h('li', {}, 'Press “Open in email”. You read it and press Send yourself.')
    ),
    h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => loadBytes(new TextEncoder().encode(SAMPLE_CSV), 'sample-export.csv', SAMPLE_AS_OF) }, 'Try it with the made-up sample file'))
  );
}

function reportScreen() {
  const r = state.report;
  const pick = h('input', {
    type: 'file',
    accept: '.csv,.txt,text/csv',
    hidden: true,
    onchange: (e) => loadFile(e.target.files[0]),
  });
  const asOf = h('input', {
    type: 'date',
    value: state.asOf,
    id: 'asof',
    'data-focus': 'asof',
    onchange: (e) => {
      if (isIsoDate(e.target.value)) {
        state.asOf = e.target.value;
        recompute();
        render();
      }
    },
  });
  const top = h(
    'div',
    { class: 'topbar' },
    h('h1', {}, 'Stuck Candidates'),
    h('span', { class: 'file' }, `${state.fileName} · ${state.prepared.meta.rowsIn} ${plural(state.prepared.meta.rowsIn, 'row')}`),
    h('span', { class: 'spacer' }),
    h('label', { for: 'asof' }, 'Count days up to', asOf),
    h('button', { class: 'btn', type: 'button', onclick: () => pick.click() }, 'Choose another file'),
    pick
  );
  return h('div', {}, top, h('div', { class: 'layout' }, sidebar(r), mainPanel(r)));
}

function emailTargets(r) {
  return r.managers.filter((m) => !m.isUnassigned && m.stuck.length > 0);
}

function selectManager(key) {
  state.selected = key;
  render({ resetScroll: true, focus: 'mgr:' + key }); // the keyboard focus follows the selection
}

function sidebar(r) {
  // ----- progress through the Monday job -----
  const targets = emailTargets(r);
  const sentCount = targets.filter((m) => state.sent[m.key]).length;
  const progress = targets.length
    ? h(
        'div',
        { class: 'progress' },
        h('div', { class: 'ptext' }, sentCount === targets.length ? '✓ All done: every manager has been emailed' : `Emails sent: ${sentCount} of ${targets.length}`),
        h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(targets.length), 'aria-valuenow': String(sentCount) }, h('span', { style: `width:${Math.round((sentCount / targets.length) * 100)}%` }))
      )
    : null;

  // ----- managers (arrow keys move between them) -----
  const list = h(
    'div',
    {
      role: 'list',
      onkeydown: (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const i = r.managers.findIndex((m) => m.key === state.selected);
        const next = r.managers[i + (e.key === 'ArrowDown' ? 1 : -1)];
        if (!next) return;
        e.preventDefault();
        selectManager(next.key);
      },
    },
    r.managers.map((m) => {
      const sub = [];
      sub.push(m.stuck.length ? `${m.stuck.length} stuck` : 'nothing stuck');
      if (m.cantTell.length) sub.push(`${m.cantTell.length} to check`);
      return h(
        'button',
        {
          class: 'mgr',
          type: 'button',
          role: 'listitem',
          'data-focus': 'mgr:' + m.key,
          'aria-current': m.key === state.selected ? 'true' : 'false',
          onclick: () => selectManager(m.key),
        },
        h(
          'span',
          {},
          h('span', { class: 'nm' }, m.name),
          h('span', { class: 'sub' }, sub.join(' · ')),
          state.sent[m.key] ? h('span', { class: 'sentmark' }, '✓ marked as sent') : null
        ),
        h('span', { class: 'badge' + (m.stuck.length ? '' : ' zero') }, String(m.stuck.length))
      );
    })
  );

  // ----- job urgency (folded away: most weeks nothing changes) -----
  const changed = r.jobs.filter((j) => (state.settings.urgency[j.key] || DEFAULT_URGENCY) !== DEFAULT_URGENCY).length;
  const jobs = r.jobs.map((j) => {
    const sel = h(
      'select',
      {
        'aria-label': `How urgent is ${j.name}`,
        'data-focus': 'job:' + j.key,
        onchange: (e) => {
          if (e.target.value === DEFAULT_URGENCY) delete state.settings.urgency[j.key];
          else state.settings.urgency[j.key] = e.target.value;
          persist();
          recompute();
          render();
        },
      },
      URGENCIES.map((u) => h('option', { value: u, selected: (state.settings.urgency[j.key] || DEFAULT_URGENCY) === u }, URGENCY_LABELS[u]))
    );
    return h('div', { class: 'jobrow' }, h('span', { title: j.name }, `${j.name} (${j.count})`), sel);
  });
  const jobsBox = h(
    'details',
    { class: 'box', open: state.jobsOpen },
    h('summary', {}, 'Job urgency', h('span', { class: 'sumnote' }, changed ? `${changed} changed` : 'all Standard')),
    jobs.length ? jobs : h('p', { class: 'hint' }, 'No job titles in this file.'),
    h('p', { class: 'hint' }, 'How fast each job must be filled. Standard unless you change it. Urgent jobs are flagged sooner, Relaxed jobs later.')
  );
  jobsBox.addEventListener('toggle', () => {
    state.jobsOpen = jobsBox.open;
  });

  // ----- the books -----
  const L = r.ledger;
  const checks = h(
    'details',
    { class: 'box' + (L.balanced ? '' : ' alarm'), open: !L.balanced || state.checksOpen },
    h('summary', {}, L.balanced ? `✓ All ${L.rowsIn} ${plural(L.rowsIn, 'row')} accounted for` : '⚠ The counts do not add up'),
    h(
      'ul',
      { class: 'ledger-list' },
      h('li', {}, `${L.stuck} stuck`),
      h('li', {}, `${L.ok} on track`),
      h('li', {}, `${L.final} finished (rejected, hired...)`),
      h('li', {}, `${L.cantTell} could not be checked`),
      h('li', {}, `${L.mergedAway} duplicate ${plural(L.mergedAway, 'row')} merged`)
    ),
    L.balanced ? h('p', { class: 'hint' }, `${L.rowsIn} rows in = ${L.accounted} placed above. Nothing was dropped.`) : h('p', { class: 'hint' }, 'Do not rely on these lists. Please tell us about this file.')
  );
  checks.addEventListener('toggle', () => {
    state.checksOpen = checks.open;
  });

  const loadInput = h('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          state.settings = importSettingsText(String(rd.result));
          persist();
          recompute();
          render();
          toast('Settings loaded.');
        } catch (err) {
          toast(err instanceof UserError ? err.message : 'Could not read that settings file.');
        }
      };
      rd.readAsText(f);
    },
  });

  return h(
    'aside',
    { class: 'side' },
    progress,
    h('h2', {}, 'Hiring managers'),
    list,
    h('div', { style: 'margin-top:8px' }, h('button', { class: 'btn small', type: 'button', onclick: () => download(`stuck-candidates-all-managers-${r.asOf}.csv`, allManagersCsv(r), 'text/csv;charset=utf-8') }, 'All managers in one CSV')),
    h('h2', {}, 'Settings and checks'),
    jobsBox,
    checks,
    h(
      'div',
      { class: 'row', style: 'margin-top:10px' },
      h('button', { class: 'btn small', type: 'button', onclick: () => download('stuck-candidates-settings.json', exportSettingsText(state.settings), 'application/json') }, 'Save settings to a file'),
      h('button', { class: 'btn small', type: 'button', onclick: () => loadInput.click() }, 'Load settings'),
      loadInput
    ),
    h('p', { class: 'hint' }, state.canRemember ? 'Email addresses and job urgency are remembered on this computer. Candidate details are never saved.' : 'This browser will not remember settings. Save them to a file and load them next time.')
  );
}

function notesPanel() {
  const warnings = state.prepared.warnings;
  if (!warnings.length) return null;
  const needs = warnings.filter((w) => w.level === 'warn').length;
  const details = h(
    'details',
    { class: 'notes', open: state.notesOpen },
    h('summary', {}, `${warnings.length} ${plural(warnings.length, 'thing')} to know about this file` + (needs ? ` (${needs} to look at)` : '')),
    warnings.map((w) =>
      h(
        'div',
        {},
        h('h3', { class: w.level === 'info' ? 'info' : '' }, (w.level === 'warn' ? '⚠ ' : 'ℹ ') + w.title + (w.items.length > 1 ? ` (${w.items.length})` : '')),
        w.items.length ? h('ul', {}, w.items.slice(0, 200).map((i) => h('li', {}, i.text))) : null
      )
    )
  );
  details.addEventListener('toggle', () => {
    state.notesOpen = details.open;
  });
  return details;
}

function dateHint() {
  let newest = '';
  for (const a of state.prepared.apps) if (a.iso && a.iso > newest) newest = a.iso;
  if (!newest) return null;
  const gap = daysBetween(newest, state.asOf);
  if (gap <= 10) return null;
  return h(
    'div',
    { class: 'banner', role: 'status' },
    h('span', {}, `The newest date in this file is ${prettyDate(newest)}, which is ${gap} days before the day being counted to (${prettyDate(state.asOf)}). If this is an older export, the days below are too high.`),
    h(
      'button',
      {
        class: 'btn small',
        type: 'button',
        onclick: () => {
          state.asOf = newest;
          recompute();
          render();
        },
      },
      `Count to ${prettyDate(newest)} instead`
    )
  );
}

function severity(overdue) {
  return overdue <= 3 ? 'mild' : 'severe';
}

function mainPanel(r) {
  const g = state.report.managers.find((m) => m.key === state.selected) || null;
  const main = h('main', { class: 'main' }, notesPanel(), dateHint());
  if (!g) {
    main.appendChild(h('p', {}, 'Pick a hiring manager on the left.'));
    return main;
  }
  const n = g.stuck.length;
  const oldest = n ? Math.max(...g.stuck.map((a) => a.days)) : 0;
  main.appendChild(
    h(
      'div',
      { class: 'head' },
      h('h2', { class: 'mname' }, g.name),
      state.sent[g.key] ? h('span', { class: 'pill good' }, '✓ marked as sent') : null
    )
  );
  main.appendChild(h('div', { class: 'meta' }, n ? `${n} stuck · longest wait ${oldest} days · counted to ${prettyDate(r.asOf)}` : `Nothing stuck · counted to ${prettyDate(r.asOf)}`));
  main.appendChild(actionsBar(g, r));
  const next = stepPanel(g);
  if (next) main.appendChild(next);
  main.appendChild(h('div', { class: 'sheet', html: managerEmailHtml(g, r) }));
  if (g.isUnassigned) {
    main.appendChild(h('p', { class: 'hint' }, 'These candidates have no hiring manager in the export. Decide who should follow them up.'));
  }
  return main;
}

function markSent(g, value) {
  if (value) state.sent[g.key] = true;
  else delete state.sent[g.key];
  if (state.stepFor === g.key) state.stepFor = null;
  render();
  if (value) toast(`${g.name} marked as sent.`);
}

// What to do next, shown until she says she has sent it (a toast would be gone in seconds).
function stepPanel(g) {
  if (state.stepFor !== g.key) return null;
  const ok = state.stepOk;
  return h(
    'div',
    { class: 'steps-panel', role: 'status' },
    h(
      'ol',
      {},
      h('li', { class: ok ? 'done' : 'warn' }, ok ? 'The full list is copied.' : 'I could not copy the list by myself. Press “Copy for email” first.'),
      h('li', {}, `Click in the message area of the email that just opened and press ${isMac ? 'Cmd' : 'Ctrl'}+V to paste the list.`),
      h('li', {}, 'Read it, then press Send in your email program.')
    ),
    h(
      'div',
      { class: 'row' },
      h('button', { class: 'btn primary small', type: 'button', onclick: () => markSent(g, true) }, 'I’ve sent it'),
      h(
        'button',
        {
          class: 'btn small',
          type: 'button',
          onclick: () => {
            state.stepFor = null;
            render();
          },
        },
        'Not yet'
      )
    )
  );
}

// More than EMAIL_MAX_ROWS rows is too long to read in an email: no email buttons, the CSV is the way to share it.
function longListBar(g, r) {
  const rows = g.stuck.length + g.cantTell.length;
  const why = `${rows.toLocaleString('en-US')} candidates is too many to read in an email (the limit is ${EMAIL_MAX_ROWS}).`;
  return h(
    'div',
    { class: 'actions toolong' },
    h('div', { class: 'toolong-note', role: 'note' }, h('strong', {}, why), ' Download the CSV instead: open it in a spreadsheet, or attach it to your own email.'),
    h('button', { class: 'btn', type: 'button', disabled: true, title: 'Too long for an email. Use Download CSV.' }, 'Open in email'),
    h('button', { class: 'btn', type: 'button', disabled: true, title: 'Too long for an email. Use Download CSV.' }, 'Copy for email'),
    h('button', { class: 'btn' + (state.sent[g.key] ? '' : ' primary'), type: 'button', onclick: () => download(fileBase(g) + '.csv', managerCsv(g), 'text/csv;charset=utf-8') }, 'Download CSV'),
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => markSent(g, !state.sent[g.key]) }, state.sent[g.key] ? '\u2713 Marked as sent (undo)' : 'Mark as sent')
  );
}

function actionsBar(g, r) {
  const nothing = g.stuck.length === 0 && g.cantTell.length === 0;
  if (nothing) {
    return h('div', { class: 'actions quiet' }, g.isUnassigned ? 'Nothing to do here.' : `Nothing is stuck for ${g.name}, so there is nothing to send this week.`);
  }

  if (tooLongForEmail(g)) return longListBar(g, r);

  const saved = state.settings.emails[g.key] || '';
  const REMEMBER = 'type it once, it is remembered';
  const stateEl = h('span', { class: 'state' + (saved ? ' ok' : '') }, saved ? '✓ saved on this computer' : REMEMBER);
  const input = h('input', {
    type: 'email',
    id: 'to',
    value: saved,
    placeholder: 'name@company.com',
    autocomplete: 'off',
    oninput: (e) => {
      const v = e.target.value.trim();
      if (!v) {
        stateEl.className = 'state';
        stateEl.textContent = REMEMBER;
      } else if (isValidEmail(v)) {
        stateEl.className = 'state ok';
        stateEl.textContent = 'looks good';
      } else {
        stateEl.className = 'state bad';
        stateEl.textContent = 'that does not look like an email address';
      }
    },
    onchange: (e) => {
      const v = e.target.value.trim();
      if (!v) {
        delete state.settings.emails[g.key];
        persist();
        stateEl.className = 'state';
        stateEl.textContent = REMEMBER;
      } else if (isValidEmail(v)) {
        state.settings.emails[g.key] = v;
        persist();
        stateEl.className = 'state ok';
        stateEl.textContent = state.canRemember ? '✓ saved on this computer' : 'will be lost when you close this page';
      }
    },
  });

  const html = managerEmailHtml(g, r);
  const text = managerPlainText(g, r);
  const primary = !state.sent[g.key];

  return h(
    'div',
    { class: 'actions' },
    h('label', { for: 'to' }, g.isUnassigned ? 'Send to' : 'To'),
    input,
    stateEl,
    h('span', { class: 'gap' }),
    h(
      'button',
      {
        class: 'btn' + (primary ? ' primary' : ''),
        type: 'button',
        onclick: async () => {
          const to = input.value.trim();
          const ok = await copyRich(html, text);
          const a = h('a', { href: mailtoUrl(isValidEmail(to) ? to : '', emailSubject(g, r), emailBodyText(g, r)) });
          document.body.appendChild(a);
          a.click();
          a.remove();
          state.stepFor = g.key;
          state.stepOk = ok;
          render();
        },
      },
      'Open in email'
    ),
    h(
      'button',
      {
        class: 'btn',
        type: 'button',
        onclick: async () => toast((await copyRich(html, text)) ? 'Copied. Paste it into an email.' : 'Could not copy. Use Download HTML instead.'),
      },
      'Copy for email'
    ),
    h('button', { class: 'btn', type: 'button', onclick: () => download(fileBase(g) + '.html', managerHtmlDocument(g, r), 'text/html;charset=utf-8') }, 'Download HTML'),
    h('button', { class: 'btn', type: 'button', onclick: () => download(fileBase(g) + '.csv', managerCsv(g), 'text/csv;charset=utf-8') }, 'Download CSV'),
    h('span', { class: 'spacer' }),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => markSent(g, !state.sent[g.key]) }, state.sent[g.key] ? '✓ Marked as sent (undo)' : 'Mark as sent')
  );
}

// ---------- start ----------
render();
if (location.hash === '#sample') loadBytes(new TextEncoder().encode(SAMPLE_CSV), 'sample-export.csv', SAMPLE_AS_OF);
