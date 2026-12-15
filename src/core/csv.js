// A small, forgiving CSV reader. Handles quotes, line breaks inside quotes,
// different separators (comma, semicolon, tab, pipe) and Excel's "sep=;" first line.

const CANDIDATES = [',', ';', '\t', '|'];

// Guess the separator from the first line (ignoring anything inside quotes).
export function detectDelimiter(text) {
  const counts = { ',': 0, ';': 0, '\t': 0, '|': 0 };
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') inQ = !inQ;
    else if (!inQ) {
      if (c === '\n' || c === '\r') break;
      if (c in counts) counts[c]++;
    }
  }
  let best = ',';
  let bestCount = 0;
  for (const d of CANDIDATES) {
    if (counts[d] > bestCount) {
      best = d;
      bestCount = counts[d];
    }
  }
  return best;
}

// Returns { delimiter, records: [{ line, cells }], blankLines, unterminatedQuote }.
// `line` is the line number in the file where the record starts (header is line 1),
// which matches the row numbers the user sees in Excel.
export function parseCsv(text) {
  let delimiter = null;
  const sep = /^sep=(.)\r?\n/i.exec(text);
  if (sep) {
    delimiter = sep[1];
    text = text.slice(sep[0].length);
  }
  if (!delimiter) delimiter = detectDelimiter(text);

  const records = [];
  let blankLines = 0;
  let row = [];
  let field = '';
  let inQ = false;
  let line = 1;
  let recLine = 1;
  const n = text.length;
  let i = 0;

  const pushRecord = () => {
    row.push(field);
    field = '';
    // skip lines that are completely empty
    let blank = true;
    for (let k = 0; k < row.length; k++) {
      if (row[k].trim() !== '') {
        blank = false;
        break;
      }
    }
    if (!blank) records.push({ line: recLine, cells: row });
    else blankLines++;
    row = [];
  };

  while (i < n) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQ = false;
        i++;
        continue;
      }
      if (c === '\n') line++;
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === '') {
      inQ = true;
      i++;
      continue;
    }
    if (c === delimiter) {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      pushRecord();
      line++;
      recLine = line;
      i++;
      continue;
    }
    field += c;
    i++;
  }
  if (field !== '' || row.length > 0) pushRecord();

  return { delimiter, records, blankLines, unterminatedQuote: inQ };
}

export function delimiterName(d) {
  return { ',': 'commas', ';': 'semicolons', '\t': 'tabs', '|': 'pipes' }[d] || 'commas';
}
