const ELEMENT = 1;

/** The prefix stays, so <title> and <media:title> in one RSS item get separate columns. */
const nameOf = (element) => element.nodeName;
const childrenOf = (element) => Array.from(element.childNodes).filter((node) => node.nodeType === ELEMENT);
const attributesOf = (element) => Array.from(element.attributes ?? []).filter((a) => !/^xmlns(:|$)/.test(a.name));
/** Text and CDATA that sit directly in the element. */
const ownText = (element) => Array.from(element.childNodes).filter((n) => n.nodeType === 3 || n.nodeType === 4).map((n) => n.nodeValue).join('').trim();

/**
 * Lists the elements that can be a row: names that appear more than once under one parent.
 * The one with the most values comes first, so a list inside each record does not win.
 */
export function recordPaths(root) {
  const found = new Map();
  (function walk(element, path) {
    const seen = {};
    for (const child of childrenOf(element)) {
      const name = nameOf(child);
      seen[name] = (seen[name] ?? 0) + 1;
      const key = `${path}/${name}`;
      const entry = found.get(key) ?? { path: key, count: 0, repeats: false, values: 0, depth: key.split('/').length };
      entry.count++;
      entry.repeats ||= seen[name] > 1;
      entry.values += childrenOf(child).length + attributesOf(child).length;
      found.set(key, entry);
      walk(child, key);
    }
  })(root, nameOf(root));
  const all = [...found.values()];
  const repeated = all.filter((e) => e.repeats).sort((a, b) => a.depth - b.depth || b.values - a.values);
  const useful = repeated.filter((e) => e.values > 0);
  const list = [...useful, ...repeated.filter((e) => e.values === 0)];
  return list.length ? list : [{ path: nameOf(root), count: 1 }];
}

function elementsAt(root, path) {
  const [first, ...rest] = path.split('/');
  if (nameOf(root) !== first) return [];
  return rest.reduce((list, name) => list.flatMap((e) => childrenOf(e).filter((c) => nameOf(c) === name)), [root]);
}

/** Turns every element at the path into a row. Attributes get an @, nested elements a dot. */
export function toRows(root, path, { join = '; ', parents = false } = {}) {
  const columns = new Set();
  /** Children that occur once in their parent. Kept, because a list can have thousands of rows under one parent. */
  const known = new Map();
  const singles = (parent) => {
    if (!known.has(parent)) {
      const children = childrenOf(parent);
      const counts = {};
      children.forEach((c) => (counts[nameOf(c)] = (counts[nameOf(c)] ?? 0) + 1));
      known.set(parent, children.filter((c) => counts[nameOf(c)] === 1));
    }
    return known.get(parent);
  };
  const records = elementsAt(root, path).map((element) => {
    const record = new Map();
    const add = (key, value) => {
      columns.add(key);
      record.set(key, record.has(key) ? record.get(key) + join + value : value);
    };
    const fill = (node, prefix) => {
      for (const a of attributesOf(node)) add(`${prefix}@${a.name}`, a.value);
      const children = childrenOf(node);
      const text = ownText(node);
      if (text || (!children.length && !attributesOf(node).length)) add(prefix.replace(/\.$/, '') || nameOf(node), text);
      for (const child of children) fill(child, `${prefix}${nameOf(child)}.`);
    };
    if (parents) {
      for (let up = element.parentNode; up && up.nodeType === ELEMENT; up = up.parentNode) {
        attributesOf(up).forEach((a) => add(`${nameOf(up)}.@${a.name}`, a.value));
        singles(up).filter((child) => !child.contains(element)).forEach((child) => fill(child, `${nameOf(up)}.${nameOf(child)}.`));
      }
    }
    fill(element, '');
    return record;
  });
  const names = [...columns];
  return records.length ? [names, ...records.map((record) => names.map((name) => record.get(name) ?? ''))] : [];
}

/** The browser says where the XML is broken, each in its own words. */
export function parseXml(text, Parser = globalThis.DOMParser) {
  const source = text.replace(/^\uFEFF/, '').trim();
  if (!source) return { root: null, error: '' };
  const doc = new Parser().parseFromString(source, 'application/xml');
  const broken = doc.getElementsByTagName('parsererror')[0];
  if (!broken) return { root: doc.documentElement, error: '' };
  const message = broken.textContent.replace(/\s+/g, ' ');
  const line = message.match(/line (?:number )?(\d+)/i)?.[1];
  const reason = message.match(/column \d+: (.*?)(?: Below is|$)/i)?.[1]?.trim();
  return { root: null, error: `This XML has a mistake${line ? ` near line ${line}` : ''}.${reason ? ` ${reason}` : ''}` };
}

const NAME_START = /^[\p{L}_]/u;
/** A column name with spaces or a leading digit is not a valid tag, so it is changed. */
export const tagName = (text, fallback = 'column') => {
  const name = text.trim().replace(/[^\p{L}\p{N}_.-]+/gu, '_').replace(/^_+|_+$/g, '');
  if (!name) return fallback;
  return NAME_START.test(name) && !/^xml/i.test(name) ? name : `_${name}`;
};

const escapeXml = (text) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function toXml(rows, rootName = 'rows', rowName = 'row') {
  if (rows.length < 1) return '';
  const root = tagName(rootName, 'rows');
  const row = tagName(rowName, 'row');
  const tags = rows[0].map((cell, i) => tagName(cell, `column${i + 1}`));
  const body = rows.slice(1).map((cells) => `  <${row}>\n${tags.map((tag, i) => `    <${tag}>${escapeXml(cells[i] ?? '')}</${tag}>\n`).join('')}  </${row}>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${root}>\n${body}</${root}>\n`;
}
