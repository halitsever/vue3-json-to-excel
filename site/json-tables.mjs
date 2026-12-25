import { toRows } from 'vue3-json-to-excel';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isRecordList = (value) => Array.isArray(value) && value.length > 0 && value.every(isObject);

/** Splits an object into its plain fields and the lists of objects inside it, at any depth of nested objects. */
function split(record, prefix = '') {
  const fields = {};
  const lists = [];
  Object.entries(record).forEach(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isRecordList(value)) lists.push({ path, items: value });
    else if (isObject(value)) {
      const inner = split(value, path);
      Object.assign(fields, inner.fields);
      lists.push(...inner.lists);
    } else fields[path] = Array.isArray(value) ? JSON.stringify(value) : value;
  });
  return { fields, lists };
}

export function hasNestedLists(data) {
  const records = Array.isArray(data) ? data : [data];
  return records.some((record) => isObject(record) && split(record).lists.length > 0);
}

const prefixed = (fields, prefix) =>
  prefix ? Object.fromEntries(Object.entries(fields).map(([key, value]) => [`${prefix}.${key}`, value])) : fields;

/**
 * Writes one row per innermost item and repeats the fields of its parents.
 * Sibling lists go to separate tables, because one table would pair rows that have nothing to do with each other.
 */
function expand(items, name, prefix, parent, tables) {
  items.forEach((item) => {
    const { fields, lists } = split(item);
    const row = { ...parent, ...prefixed(fields, prefix) };
    if (!lists.length) {
      if (!tables.has(name)) tables.set(name, []);
      tables.get(name).push(row);
      return;
    }
    lists.forEach((list) => {
      const inner = prefix ? `${prefix}.${list.path}` : list.path;
      expand(list.items, lists.length > 1 ? `${name}.${list.path}` : name, inner, row, tables);
    });
  });
}

/** One table per list. Fields that sit next to the lists go to a table of their own. */
export function toTables(data, listsAsRows) {
  if (!listsAsRows) return [{ name: 'Sheet1', rows: toRows(data) }];
  const tables = new Map();
  if (Array.isArray(data)) {
    const records = data.map((item) => (isObject(item) ? item : { value: Array.isArray(item) ? JSON.stringify(item) : item }));
    expand(records, 'Sheet1', '', {}, tables);
  } else {
    const { fields, lists } = split(data);
    lists.forEach((list) => expand(list.items, list.path, '', {}, tables));
    if (Object.keys(fields).length) tables.set(tables.has('Info') ? 'Info fields' : 'Info', [fields]);
  }
  return [...tables].map(([name, rows]) => ({ name, rows }));
}

/** First-seen column order, the same order that SheetJS json_to_sheet writes. */
export function columnsOf(rows) {
  return [...new Set(rows.flatMap((row) => Object.keys(row)))];
}

/** Excel allows 31 characters, none of []:*?/\ and no two names that differ only in case. */
export function sheetNames(names) {
  const used = new Set();
  return names.map((name) => {
    const base = name.replace(/[[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').trim() || 'Sheet';
    let result = base.slice(0, 31);
    for (let i = 2; used.has(result.toLowerCase()); i++) result = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
    used.add(result.toLowerCase());
    return result;
  });
}

/** Field names of the GST portal's GSTR-1 file. */
const GST_LABELS = {
  gstin: 'Your GSTIN',
  fp: 'Return period',
  ctin: 'Customer GSTIN',
  inum: 'Invoice number',
  idt: 'Invoice date',
  val: 'Total value',
  pos: 'Place of supply',
  rchrg: 'Reverse charge',
  inv_typ: 'Invoice type',
  etin: 'E-commerce GSTIN',
  sply_ty: 'Supply type',
  ntty: 'Note type',
  nt_num: 'Note number',
  ntnum: 'Note number',
  nt_dt: 'Note date',
  ntdt: 'Note date',
  num: 'Line',
  rt: 'Rate (%)',
  txval: 'Taxable value',
  iamt: 'IGST',
  camt: 'CGST',
  samt: 'SGST',
  csamt: 'Cess',
  hsn_sc: 'HSN/SAC',
  desc: 'Description',
  uqc: 'Unit',
  qty: 'Quantity',
  totnum: 'Total issued',
  cancel: 'Cancelled',
  net_issue: 'Net issued',
};

export function isGstReturn(data) {
  return isObject(data) && 'gstin' in data && 'fp' in data;
}

/** Keeps the original name when two columns of one table would end up with the same label. */
export function withGstLabels(rows) {
  const columns = columnsOf(rows);
  const labels = columns.map((column) => GST_LABELS[column.split('.').pop()] ?? column);
  const names = new Map(columns.map((column, i) => [column, labels.indexOf(labels[i]) === labels.lastIndexOf(labels[i]) ? labels[i] : column]));
  return rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [names.get(key), value])));
}
