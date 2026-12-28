const SEPARATOR_ROW = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Splits a Markdown row at the pipes that are not escaped. */
function markdownCells(line) {
  const text = line.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1');
  return text.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n'));
}

const alignOf = (cell) => {
  const mark = cell.trim();
  if (/^:-+:$/.test(mark)) return 'center';
  if (/^-+:$/.test(mark)) return 'right';
  return /^:-+$/.test(mark) ? 'left' : '';
};

/** The candidate that splits the first record most often wins. Quoted text does not count. */
export function delimiterOf(text) {
  const bare = text.replace(/"(?:[^"]|"")*"/g, '');
  const line = bare.split(/\r\n|\n|\r/).find((l) => l.trim()) ?? '';
  return ['\t', ',', ';', '|'].map((d) => [d, line.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
}

/** Reads CSV, TSV or cells copied from a spreadsheet, with quotes as in RFC 4180. */
export function readDelimited(source, delimiter = delimiterOf(source)) {
  const text = source.replace(/^\uFEFF/, '');
  const rows = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    rows.at(-1).push(cell);
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) endCell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endCell();
      rows.push([]);
    } else cell += c;
  }
  endCell();
  return rows.filter((row) => row.some((value) => value.trim() !== ''));
}

/** Takes a Markdown table as well, so an existing one can be cleaned up. */
export function readTable(source) {
  const lines = source.split(/\r\n|\n|\r/).filter((line) => line.trim());
  if (lines.length > 1 && lines[0].includes('|') && SEPARATOR_ROW.test(lines[1])) {
    return { rows: [lines[0], ...lines.slice(2)].map(markdownCells), aligns: markdownCells(lines[1]).map(alignOf) };
  }
  return { rows: readDelimited(source), aligns: [] };
}

export function toCsv(rows, delimiter = ',', quoteAll = false) {
  const width = Math.max(0, ...rows.map((row) => row.length));
  const write = (value) => {
    const needed = quoteAll || value.includes(delimiter) || /["\r\n]|^\s|\s$/.test(value);
    return needed ? `"${value.replace(/"/g, '""')}"` : value;
  };
  return rows.map((row) => Array.from({ length: width }, (_, i) => write(row[i] ?? '')).join(delimiter) + '\r\n').join('');
}

const markdownCell = (value) => value.trim().replace(/(?<!\\)\|/g, '\\|').replace(/\r\n|\n|\r/g, '<br>');

/** Chinese, Japanese, Korean and emoji characters take two columns in a monospace font. */
export const widthOf = (text) => [...text].reduce((n, c) => n + (/[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60]|\p{Extended_Pictographic}/u.test(c) ? 2 : 1), 0);

export function toMarkdown(rows, aligns = [], padded = true) {
  if (!rows.length) return '';
  const count = Math.max(...rows.map((row) => row.length));
  const cells = rows.map((row) => Array.from({ length: count }, (_, i) => markdownCell(row[i] ?? '')));
  const widths = Array.from({ length: count }, (_, i) => (padded ? Math.max(3, ...cells.map((row) => widthOf(row[i]))) : 3));
  const pad = (text, i) => {
    const space = padded ? Math.max(0, widths[i] - widthOf(text)) : 0;
    const left = aligns[i] === 'right' ? space : aligns[i] === 'center' ? space >> 1 : 0;
    return ' '.repeat(left) + text + ' '.repeat(space - left);
  };
  const line = (parts) => `| ${parts.join(' | ')} |`;
  const marks = widths.map((width, i) => {
    const left = aligns[i] === 'left' || aligns[i] === 'center' ? ':' : '';
    const right = aligns[i] === 'right' || aligns[i] === 'center' ? ':' : '';
    return left + '-'.repeat(width - left.length - right.length) + right;
  });
  return [line(cells[0].map(pad)), line(marks), ...cells.slice(1).map((row) => line(row.map(pad)))].join('\n');
}

const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[- ]?\d{1,4}$/i;

/** What Excel does to a value when a .csv file is opened with a double click. */
export function excelChange(value) {
  const text = value.trim();
  if (/^0\d+$/.test(text)) return 'loses its leading zeros';
  if (/^\d{16,}$/.test(text)) return 'keeps 15 digits, the rest become zeros';
  if (/^\d{12,15}$/.test(text)) return 'is shown as 1.23E+11';
  if (/^\d+e\d+$/i.test(text)) return 'is read as a power of ten';
  if (/^\d{1,2}[-/]\d{1,2}$/.test(text) || MONTH.test(text)) return 'can turn into a date';
  if (/^[=@]/.test(text) || /^[+-]\D/.test(text)) return 'is read as a formula';
  return '';
}
