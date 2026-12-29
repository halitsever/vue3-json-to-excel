/** Puts cells with colspan and rowspan on a grid. Covered places repeat the value or stay empty. */
export function gridOf(rows, repeat = true) {
  const grid = rows.map(() => []);
  rows.forEach((cells, r) => {
    let c = 0;
    cells.forEach((cell) => {
      while (grid[r][c] !== undefined) c++;
      const wide = Math.max(1, cell.colspan || 1);
      /** rowspan="0" reaches to the last row. */
      const high = cell.rowspan === 0 ? rows.length - r : Math.max(1, cell.rowspan || 1);
      for (let y = r; y < Math.min(rows.length, r + high); y++) {
        for (let x = c; x < c + wide; x++) grid[y][x] = repeat || (y === r && x === c) ? cell.text : '';
      }
      c += wide;
    });
  });
  const width = Math.max(0, ...grid.map((row) => row.length));
  return grid.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? '')).filter((row) => row.some((value) => value !== ''));
}

const BLOCK = /^(P|DIV|LI|H[1-6]|TR|SECTION)$/;

/** The text as a reader sees it: one space between words, a line break for <br> and blocks. */
function textOf(cell) {
  let out = '';
  const walk = (node) => {
    if (node.nodeType === 3) out += node.data.replace(/[ \t\r\n\f]+/g, ' ');
    else if (node.nodeType === 1 && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(node.nodeName)) {
      if (node.nodeName === 'BR') out += '\n';
      else if (node.nodeName === 'IMG') out += node.getAttribute('alt') ?? '';
      else {
        const block = BLOCK.test(node.nodeName);
        if (block) out += '\n';
        node.childNodes.forEach(walk);
        if (block) out += '\n';
      }
    }
  };
  cell.childNodes.forEach(walk);
  return out.replace(/\u00a0/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').replace(/ {2,}/g, ' ').trim();
}

/** Every table in the source, without rendering it. Loose rows without a <table> tag work too. */
export function readHtmlTables(source) {
  const html = /<table[\s>]/i.test(source) ? source : `<table>${source}</table>`;
  const page = new DOMParser().parseFromString(html, 'text/html');
  return [...page.querySelectorAll('table')]
    .map((table, i) => ({
      name: table.caption?.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) || `Table ${i + 1}`,
      cells: [...table.rows].map((row) => [...row.cells].map((cell) => ({ text: textOf(cell), colspan: cell.colSpan, rowspan: cell.rowSpan }))),
    }))
    .filter((table) => table.cells.some((row) => row.length));
}

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

export function toHtml(rows, header = true) {
  const line = (row, tag, more = '') => `    <tr>${row.map((value) => `<${tag}${more}>${escape(value)}</${tag}>`).join('')}</tr>`;
  const body = header ? rows.slice(1) : rows;
  return [
    '<table>',
    ...(header && rows.length ? ['  <thead>', line(rows[0], 'th', ' scope="col"'), '  </thead>'] : []),
    '  <tbody>',
    ...body.map((row) => line(row, 'td')),
    '  </tbody>',
    '</table>',
  ].join('\n');
}

export function toJson(rows, header = true) {
  if (!header) return JSON.stringify(rows, null, 2);
  const names = [];
  (rows[0] ?? []).forEach((name, i) => {
    const base = name.trim() || `column ${i + 1}`;
    let unique = base;
    for (let n = 2; names.includes(unique); n++) unique = `${base} ${n}`;
    names.push(unique);
  });
  return JSON.stringify(rows.slice(1).map((row) => Object.fromEntries(names.map((name, i) => [name, row[i] ?? '']))), null, 2);
}
