const isBranch = (value) => value !== null && typeof value === 'object';
const isWord = (key) => /^[A-Za-z_$][\w$]*$/.test(key);

/** Every value in the document in reading order. A path is a list of keys (strings) and array indexes (numbers). */
export function* walk(value, path = []) {
  yield { path, value };
  if (!isBranch(value)) return;
  if (Array.isArray(value)) for (let i = 0; i < value.length; i++) yield* walk(value[i], [...path, i]);
  else for (const key of Object.keys(value)) yield* walk(value[key], [...path, key]);
}

/** Rows to show, with the number of all matches. The query is looked up in the last key and in plain values. */
export function search(data, query, limit) {
  const q = query.trim().toLowerCase();
  const rows = [];
  let total = 0;
  for (const node of walk(data)) {
    const key = node.path[node.path.length - 1];
    if (q && !(typeof key === 'string' && key.toLowerCase().includes(q)) && !(!isBranch(node.value) && String(node.value).toLowerCase().includes(q))) continue;
    total++;
    if (rows.length < limit) rows.push(node);
  }
  return { rows, total };
}

/** JSONPath string literal from RFC 9535, section 2.3.1. */
function single(key) {
  const short = { '\b': '\\b', '\f': '\\f', '\n': '\\n', '\r': '\\r', '\t': '\\t', "'": "\\'", '\\': '\\\\' };
  return `'${key.replace(/[\u0000-\u001f'\\]/g, (c) => short[c] ?? `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}'`;
}

export function toJsonPath(path, every = false) {
  return '$' + path.map((p) => (typeof p === 'number' ? (every ? '[*]' : `[${p}]`) : /^[A-Za-z_]\w*$/.test(p) ? `.${p}` : `[${single(p)}]`)).join('');
}

export function toJavaScript(path, safe = false) {
  const dot = safe ? '?.' : '';
  return 'data' + path.map((p) => (typeof p === 'string' && isWord(p) ? `${dot || '.'}${p}` : `${dot}[${JSON.stringify(p)}]`)).join('');
}

/** A JSON string is also a valid Python string. */
export const toPython = (path) => 'data' + path.map((p) => `[${JSON.stringify(p)}]`).join('');

const JQ_WORDS = new Set('and as catch def elif else end foreach if import include label module not or reduce then try __loc__'.split(' '));

/** The filter in single quotes, ready for a POSIX shell. */
export function toJq(path, every = false) {
  let filter = '';
  path.forEach((p) => {
    if (typeof p === 'number') filter += `${filter ? '' : '.'}[${every ? '' : p}]`;
    else if (/^[A-Za-z_]\w*$/.test(p) && !JQ_WORDS.has(p)) filter += `.${p}`;
    else filter += `${filter ? '' : '.'}[${JSON.stringify(p)}]`;
  });
  return `jq '${(filter || '.').replace(/'/g, "'\\''")}' data.json`;
}

/** The last step uses ->> for a plain value, so PostgreSQL returns text instead of JSON. */
export function toPostgres(path, value) {
  return (
    'data' +
    path
      .map((p, i) => ` ${i === path.length - 1 && !isBranch(value) ? '->>' : '->'} ${typeof p === 'number' ? p : `'${p.replace(/'/g, "''")}'`}`)
      .join('')
  );
}

export function preview(value) {
  if (Array.isArray(value)) return `[ ] ${value.length} ${value.length === 1 ? 'item' : 'items'}`;
  if (isBranch(value)) {
    const n = Object.keys(value).length;
    return `{ } ${n} ${n === 1 ? 'key' : 'keys'}`;
  }
  const text = JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}
