// Small text helpers shared by every step.

// Tidy a cell: odd spaces -> normal, invisible characters removed, runs of spaces collapsed.
export function cleanText(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[​-‍⁠﻿]/g, '')
    .replace(/[   \t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Values people type when they mean "nothing here".
const BLANK_LIKE = new Set(['', 'n/a', 'na', 'none', 'null', 'nil', '-', '--', 'tbd', 'unknown', '?']);

export function isBlankLike(value) {
  return BLANK_LIKE.has(cleanText(value).toLowerCase());
}

// Key used to compare names, jobs and statuses: case and spacing do not matter.
export function keyOf(value) {
  return cleanText(value).toLowerCase();
}

export function plural(n, one, many) {
  return n === 1 ? one : many || one + 's';
}
