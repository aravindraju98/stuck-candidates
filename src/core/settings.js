import { UserError } from './errors.js';
import { normalizeUrgency } from './rules.js';

// What the page remembers on this computer: job urgency and manager email addresses.
// Candidate data is never stored.

export const SETTINGS_KEY = 'stuck-candidates:settings:v1';

export function emptySettings() {
  return { version: 1, urgency: {}, emails: {} };
}

export function isValidEmail(text) {
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(text || '').trim());
}

// Keep only well-formed entries, whatever came in.
export function sanitizeSettings(obj) {
  const out = emptySettings();
  if (!obj || typeof obj !== 'object') return out;
  if (obj.urgency && typeof obj.urgency === 'object') {
    for (const [k, v] of Object.entries(obj.urgency)) {
      const u = normalizeUrgency(v);
      if (u && typeof k === 'string' && k) out.urgency[k] = u;
    }
  }
  if (obj.emails && typeof obj.emails === 'object') {
    for (const [k, v] of Object.entries(obj.emails)) {
      if (typeof k === 'string' && k && isValidEmail(v)) out.emails[k] = String(v).trim();
    }
  }
  return out;
}

export function loadSettings(storage) {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    return raw ? sanitizeSettings(JSON.parse(raw)) : emptySettings();
  } catch (e) {
    return emptySettings();
  }
}

// Returns false when the browser will not let us save (private window, blocked storage).
export function saveSettings(storage, settings) {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch (e) {
    return false;
  }
}

export function exportSettingsText(settings) {
  return JSON.stringify({ app: 'stuck-candidates', ...settings }, null, 2) + '\n';
}

export function importSettingsText(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch (e) {
    throw new UserError('bad_settings', 'That is not a settings file saved from this tool. Use the "Save settings" button to make one.');
  }
  if (!obj || typeof obj !== 'object' || (!obj.urgency && !obj.emails)) {
    throw new UserError('bad_settings', 'That file does not contain any settings from this tool.');
  }
  return sanitizeSettings(obj);
}
