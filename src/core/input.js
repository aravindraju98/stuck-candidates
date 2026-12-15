import { UserError } from './errors.js';

// Turn the raw bytes of a file into text. Refuses files that are clearly not CSV.
// Returns { text, encoding }.
export function decodeBytes(bytes) {
  if (!bytes || bytes.length === 0) {
    throw new UserError('empty', 'The file is empty. Export the applicants from Discovered again and make sure the file has data in it.');
  }
  const b = bytes;
  if (b[0] === 0x50 && b[1] === 0x4b) {
    throw new UserError('excel', 'This looks like an Excel file (or another zipped file), not a CSV. In Excel choose File > Save As > "CSV (Comma delimited)" and drop the new file in.');
  }
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) {
    throw new UserError('excel', 'This looks like an old Excel file (.xls), not a CSV. In Excel choose File > Save As > "CSV (Comma delimited)" and drop the new file in.');
  }
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) {
    throw new UserError('pdf', 'This is a PDF, not a CSV export. Export the applicants from Discovered as a CSV file.');
  }

  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(b.subarray(3)), encoding: 'UTF-8' };
  }
  if (b[0] === 0xff && b[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'UTF-16' };
  }
  if (b[0] === 0xfe && b[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'UTF-16' };
  }

  // A zero byte in a text file means it is a binary file.
  const scan = Math.min(b.length, 4096);
  for (let i = 0; i < scan; i++) {
    if (b[i] === 0) {
      throw new UserError('binary', 'This does not look like a text/CSV file. Export the applicants from Discovered as a CSV file.');
    }
  }

  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'UTF-8' };
  } catch (e) {
    return { text: new TextDecoder('windows-1252').decode(b), encoding: 'Windows-1252' };
  }
}
