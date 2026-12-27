/** Why a line fails, in plain words. The parser's own message is shown next to it. */
function hintFor(raw) {
  /** Text inside quotes must not look like structure. */
  const bare = raw.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (/^[[{\]}],?$/.test(bare) || /^""\s*:/.test(bare)) return 'This looks like JSON spread over several lines. In JSONL each record is on one line.';
  if (/^[{[].*[}\]],$/.test(bare)) return 'Remove the comma at the end of the line.';
  if (/[}\]]\s*[{[]/.test(bare)) return 'Two records are on one line. Put a line break between them.';
  if (/[{[,:]\s*'/.test(bare)) return 'Use double quotes. Single quotes come from printing a Python dict.';
  if (/[:[,]\s*(NaN|-?Infinity|None|True|False|undefined)\b/.test(bare)) return 'NaN, None, True and False are not JSON. Use null, true or false.';
  if (/^[{[]/.test(bare) && !/[}\]]$/.test(bare)) return 'The line ends too early. The file may have been cut off.';
  return '';
}

function messageOf(raw) {
  try {
    JSON.parse(raw);
    return '';
  } catch (e) {
    /** Each line is parsed alone, so the parser always says "line 1". */
    return e.message.replace(/ \(line \d+ column \d+\)/, '');
  }
}

/**
 * Checks every line but keeps only its text, so a big file does not stay in memory twice.
 * A whole JSON array is accepted too and becomes one line per item.
 */
export function readJsonl(source) {
  const text = source.replace(/^\uFEFF/, '');
  const start = text.trimStart()[0];
  if (start === '[' || start === '{') {
    /** A normal .json file: valid as a whole and longer than one line, or a list of records. */
    try {
      const whole = JSON.parse(text);
      if (Array.isArray(whole) && whole.length && whole.every((v) => v !== null && typeof v === 'object')) {
        return { wasJson: true, blank: 0, errors: [], lines: whole.map((v, i) => ({ number: i + 1, raw: JSON.stringify(v) })) };
      }
      if (!Array.isArray(whole) && text.trim().includes('\n')) return { wasJson: true, blank: 0, errors: [], lines: [{ number: 1, raw: JSON.stringify(whole) }] };
    } catch {
      /** JSONL lands here, because a second record is an error for a JSON parser. */
    }
  }
  const lines = [];
  const errors = [];
  let blank = 0;
  text.split('\n').forEach((value, i, all) => {
    const raw = value.trim();
    if (!raw) {
      if (i < all.length - 1) blank++;
      return;
    }
    const message = messageOf(raw);
    if (message) errors.push({ number: i + 1, raw, message, hint: hintFor(raw) });
    else lines.push({ number: i + 1, raw });
  });
  return { wasJson: false, blank, errors, lines };
}

/** toRows wants objects, so a line that holds a plain value or a list gets one column. */
export function asRecord(raw) {
  const value = JSON.parse(raw);
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : { value: Array.isArray(value) ? JSON.stringify(value) : value };
}

/** Excel refuses to store more than 32,767 characters in one cell. */
export function fitCells(rows, limit = 32767) {
  let cut = 0;
  const fitted = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => {
        if (typeof value !== 'string' || value.length <= limit) return [key, value];
        cut++;
        return [key, value.slice(0, limit)];
      }),
    ),
  );
  return { rows: fitted, cut };
}
