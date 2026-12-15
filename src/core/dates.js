import { cleanText } from './text.js';

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function pad(n) {
  return String(n).padStart(2, '0');
}

function isRealDate(y, m, d) {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function make(y, m, d) {
  return isRealDate(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
}

function fullYear(y) {
  return y < 100 ? 2000 + y : y;
}

const RE_ISO = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s,].*)?$/;
const RE_NUM = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[T\s,].*)?$/;
const RE_DMY_TEXT = /^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]+([A-Za-z]{3,9})\.?[\s\-/.,]+(\d{4}|\d{2})(?:[T\s,].*)?$/;
const RE_MDY_TEXT = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?:[T\s,].*)?$/;
const RE_SERIAL = /^(\d{5})(?:\.\d+)?$/;

// Look at every slash/dash date in the file to decide whether it is month/day or day/month.
// A value like 11/25/2026 can only be month/day. 25/11/2026 can only be day/month.
// Returns { order: 'MDY' | 'DMY', proofMDY, proofDMY, ambiguousCount, assumed }.
export function inferOrder(rawDates) {
  let proofMDY = 0;
  let proofDMY = 0;
  let ambiguousCount = 0;
  for (const raw of rawDates) {
    const m = RE_NUM.exec(cleanText(raw));
    if (!m) continue;
    const a = +m[1];
    const b = +m[2];
    if (a > 12 && b <= 12) proofDMY++;
    else if (b > 12 && a <= 12) proofMDY++;
    else if (a <= 12 && b <= 12 && a !== b) ambiguousCount++;
  }
  let order = 'MDY';
  let assumed = false;
  if (proofDMY > proofMDY) order = 'DMY';
  else if (proofDMY === proofMDY) assumed = ambiguousCount > 0; // no proof either way: we are guessing
  return { order, proofMDY, proofDMY, ambiguousCount, assumed };
}

// Read one date. Returns { iso: 'YYYY-MM-DD', ambiguous } or { error: true }.
export function parseDate(raw, order = 'MDY') {
  const s = cleanText(raw);
  if (!s) return { error: true };
  let m;

  if ((m = RE_ISO.exec(s))) {
    const iso = make(+m[1], +m[2], +m[3]);
    return iso ? { iso, ambiguous: false } : { error: true };
  }

  if ((m = RE_NUM.exec(s))) {
    const a = +m[1];
    const b = +m[2];
    const y = fullYear(+m[3]);
    let month;
    let day;
    let ambiguous = false;
    if (a > 12) {
      day = a;
      month = b;
    } else if (b > 12) {
      month = a;
      day = b;
    } else {
      ambiguous = a !== b;
      if (order === 'DMY') {
        day = a;
        month = b;
      } else {
        month = a;
        day = b;
      }
    }
    const iso = make(y, month, day);
    return iso ? { iso, ambiguous } : { error: true };
  }

  if ((m = RE_DMY_TEXT.exec(s))) {
    const month = MONTHS[m[2].slice(0, 3).toLowerCase()];
    const iso = month ? make(fullYear(+m[3]), month, +m[1]) : null;
    return iso ? { iso, ambiguous: false } : { error: true };
  }

  if ((m = RE_MDY_TEXT.exec(s))) {
    const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    const iso = month ? make(+m[3], month, +m[2]) : null;
    return iso ? { iso, ambiguous: false } : { error: true };
  }

  if ((m = RE_SERIAL.exec(s))) {
    // Excel stores dates as a day count from 30 Dec 1899.
    const serial = +m[1];
    if (serial >= 25000 && serial <= 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      const iso = make(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      return iso ? { iso, ambiguous: false } : { error: true };
    }
  }

  return { error: true };
}

export function dayNumber(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

// Whole days from isoA to isoB (positive when B is later).
export function daysBetween(isoA, isoB) {
  return dayNumber(isoB) - dayNumber(isoA);
}

export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isIsoDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && make(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)) === s;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 2026-11-30 -> "30 Nov 2026" (unambiguous for readers everywhere).
export function prettyDate(iso) {
  if (!isIsoDate(iso)) return iso || '';
  return `${+iso.slice(8, 10)} ${MONTH_NAMES[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
}
