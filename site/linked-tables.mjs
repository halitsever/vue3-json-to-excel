const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isRecordList = (value) => Array.isArray(value) && value.length > 0 && value.every(isObject);

function split(record, prefix = '', fields = {}, lists = []) {
  Object.entries(record).forEach(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isRecordList(value)) lists.push({ path, items: value });
    else if (isObject(value) && Object.keys(value).length) split(value, path, fields, lists);
    else fields[path] = value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
  });
  return { fields, lists };
}

/** The column that can stand for a record: filled and different in every row, a name such as id first. */
function keyOf(rows) {
  const names = Object.keys(rows[0] ?? {}).filter((name) => {
    const values = rows.map((row) => row[name]);
    return values.every((v) => (typeof v === 'string' && v !== '') || typeof v === 'number') && new Set(values).size === rows.length;
  });
  return names.find((name) => /(^|[._-])(id|uuid|key|code|number|no)$/i.test(name) || /[a-z]I[dD]$/.test(name)) ?? names[0];
}

/**
 * One table per list, like tables in a database. Every row of an inner list carries the key of the record it came from,
 * so nothing is repeated. A list without a usable key gets a "row" column.
 */
export function toLinkedTables(data) {
  let start = { name: 'records', items: Array.isArray(data) ? data : [data] };
  const tables = [];
  if (isObject(data)) {
    const top = split(data);
    if (top.lists.length === 1) {
      start = { name: top.lists[0].path, items: top.lists[0].items };
      if (Object.keys(top.fields).length) tables.push({ name: 'info', rows: [top.fields] });
    }
  }
  const queue = [{ name: start.name, entries: start.items.map((item) => ({ link: {}, item: isObject(item) ? item : { value: item } })) }];
  while (queue.length) {
    const { name, entries } = queue.shift();
    const parts = entries.map(({ item }) => split(item));
    const listPaths = new Set(parts.flatMap((part) => part.lists.map((list) => list.path)));
    parts.forEach(({ fields }) => listPaths.forEach((path) => fields[path] === '[]' && delete fields[path]));
    const hasLists = parts.some((part) => part.lists.length);
    const key = hasLists ? keyOf(parts.map((part) => part.fields)) : undefined;
    const rows = parts.map((part, i) => ({ ...(hasLists && !key ? { row: i + 1 } : {}), ...entries[i].link, ...part.fields }));
    tables.push({ name, rows });
    const inner = new Map();
    parts.forEach((part, i) =>
      part.lists.forEach(({ path, items }) => {
        const child = name === 'records' ? path : `${name}.${path}`;
        if (!inner.has(child)) inner.set(child, []);
        const link = { [`${name}.${key ?? 'row'}`]: key ? part.fields[key] : i + 1 };
        items.forEach((item) => inner.get(child).push({ link, item }));
      })
    );
    inner.forEach((list, child) => queue.push({ name: child, entries: list }));
  }
  return tables;
}
