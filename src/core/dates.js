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
const RE_NUM = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{2})(?:[T\s,].*)?$/; // month/day/year; dots are not US style, so 12.11.2026 is refused
const RE_DMY_TEXT = /^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]+([A-Za-z]{3,9})\.?[\s\-/.,]+(\d{4}|\d{2})(?:[T\s,].*)?$/;
const RE_MDY_TEXT = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?:[T\s,].*)?$/;
const RE_SERIAL = /^(\d{5})(?:\.\d+)?$/;

// Dates from Discovered are US format: month/day/year. `11/12/2026` is 12 November 2026.
// This is an assumption (see the README), so it is never worked out from the file:
// a value that cannot be month/day/year (for example 25/11/2026) is NOT reinterpreted, it is reported as unreadable.
// Read one date. Returns { iso: 'YYYY-MM-DD' } or { error: true }.
export function parseDate(raw) {
  const s = cleanText(raw);
  if (!s) return { error: true };
  let m;

  if ((m = RE_ISO.exec(s))) {
    const iso = make(+m[1], +m[2], +m[3]);
    return iso ? { iso } : { error: true };
  }

  if ((m = RE_NUM.exec(s))) {
    const iso = make(fullYear(+m[3]), +m[1], +m[2]); // month first, then day
    return iso ? { iso } : { error: true };
  }

  if ((m = RE_DMY_TEXT.exec(s))) {
    const month = MONTHS[m[2].slice(0, 3).toLowerCase()];
    const iso = month ? make(fullYear(+m[3]), month, +m[1]) : null;
    return iso ? { iso } : { error: true };
  }

  if ((m = RE_MDY_TEXT.exec(s))) {
    const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    const iso = month ? make(+m[3], month, +m[2]) : null;
    return iso ? { iso } : { error: true };
  }

  if ((m = RE_SERIAL.exec(s))) {
    // Excel stores dates as a day count from 30 Dec 1899.
    const serial = +m[1];
    if (serial >= 25000 && serial <= 80000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      const iso = make(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      return iso ? { iso } : { error: true };
    }
  }

  return { error: true };
}

// A number-and-slash date that only makes sense as day/month (25/11/2026). Used to explain why it was refused.
export function looksDayMonth(raw) {
  const m = RE_NUM.exec(cleanText(raw));
  return !!m && +m[1] > 12 && +m[2] <= 12;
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
