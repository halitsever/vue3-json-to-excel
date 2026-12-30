/**
 * Takes // and block comments (and # ones when asked) out of JSON. Text inside double quotes is never touched, so
 * "https://" survives. Every other character stays in its line, so a parser error still points at the right place.
 */
export function stripComments(source, { hash = true, commas = true } = {}) {
  const comments = [];
  const removedCommas = [];
  let out = '';
  let line = 1;
  let comma = -1;
  let commaLine = 0;
  let i = 0;
  const take = (text) => {
    out += text;
    line += text.split('\n').length - 1;
  };
  while (i < source.length) {
    const c = source[i];
    const two = source.slice(i, i + 2);
    if (c === '"') {
      let end = i + 1;
      while (end < source.length && source[end] !== '"' && source[end] !== '\n') end += source[end] === '\\' ? 2 : 1;
      take(source.slice(i, end + 1));
      i = end + 1;
      comma = -1;
    } else if (two === '//' || (hash && c === '#')) {
      let end = i;
      while (end < source.length && !/[\n\r]/.test(source[end])) end++;
      comments.push({ line, text: source.slice(i, end).trim() });
      out = out.replace(/[ \t]+$/, '');
      i = end;
    } else if (two === '/*') {
      const close = source.indexOf('*/', i + 2);
      if (close < 0) return { text: source, comments, removedCommas, open: line };
      const body = source.slice(i, close + 2);
      comments.push({ line, text: body });
      take(body.replace(/[^\n\r]/g, ''));
      i = close + 2;
    } else {
      if (commas && /[}\]]/.test(c) && comma >= 0) {
        out = out.slice(0, comma) + out.slice(comma + 1);
        removedCommas.push(commaLine);
      }
      if (!/\s/.test(c)) comma = -1;
      if (c === ',' && /[^\s,[{:]\s*$/.test(out)) {
        comma = out.length;
        commaLine = line;
      }
      take(c);
      i++;
    }
  }
  return { text: out, comments, removedCommas, open: 0 };
}

/** The cleaned text without the empty lines the comments left behind, or the first thing that is still wrong. */
export function clean(source, options) {
  const { text, comments, removedCommas, open } = stripComments(source, options);
  if (open) return { ok: false, comments, removedCommas, error: `The /* comment that starts on line ${open} is never closed.` };
  const before = source.split(/\r\n?|\n/);
  const lines = text.split(/\r\n?|\n/);
  const kept = lines.filter((row, i) => row.trim() || !before[i]?.trim()).join('\n').trim();
  try {
    JSON.parse(text.replace(/^\uFEFF/, ''));
    return { ok: true, text: kept, comments, removedCommas };
  } catch (error) {
    const single = /(^|[{[:,]\s*)'/.test(text) || /[{,]\s*[A-Za-z_$][\w$]*\s*:/.test(text.replace(/"(?:\\.|[^"\\])*"/g, '""'));
    return { ok: false, text: kept, comments, removedCommas, error: error.message, json5: single };
  }
}
