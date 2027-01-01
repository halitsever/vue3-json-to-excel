const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isScalarList = (value) => Array.isArray(value) && value.every((item) => item === null || typeof item !== 'object');

/** Reads a JSON document or JSON Lines and finds the list that should become rows. */
export function readRows(source) {
  const text = source.replace(/^\uFEFF/, '').trim();
  if (!text) return { error: 'Paste JSON or open a file.' };
  let data;
  let lines = false;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const parts = text.split(/\r?\n/).filter((line) => line.trim());
    try {
      if (parts.length < 2) throw error;
      data = parts.map((line) => JSON.parse(line));
      lines = true;
    } catch {
      return { error: `This is not valid JSON: ${error.message}` };
    }
  }
  const path = lines ? [] : listPath(data);
  const rows = path ? path.reduce((node, key) => node[key], data) : [data];
  if (!rows.every(isObject)) return { error: 'A row has to be an object, like {"name": "Ada"}. This JSON holds plain values.' };
  if (!rows.length) return { error: 'The list is empty, so there are no rows.' };
  return { rows, path, lines };
}

/** The list of objects closest to the top. Null when the document is one record. */
function listPath(data) {
  if (Array.isArray(data)) return [];
  let level = [[data, []]];
  while (level.length) {
    const next = [];
    for (const [node, path] of level) {
      if (!isObject(node)) continue;
      for (const [key, value] of Object.entries(node)) {
        if (Array.isArray(value) && value.length && value.every(isObject)) return [...path, key];
        next.push([value, [...path, key]]);
      }
    }
    level = next;
  }
  return null;
}

export const isNested = (rows) => rows.some((row) => Object.values(row).some((value) => value !== null && typeof value === 'object'));

function cell(value) {
  if (value === null || value === undefined) return '';
  if (isScalarList(value)) return value.map((item) => item ?? '').join('; ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function flatten(row, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(row)) {
    if (isObject(value) && Object.keys(value).length) flatten(value, `${prefix}${key}.`, out);
    else out.set(prefix + key, cell(value));
  }
  return out;
}

/** The same table the scripts write, for the preview. */
export function toTable(rows) {
  const flat = rows.map((row) => flatten(row));
  const columns = [...new Set(flat.flatMap((row) => [...row.keys()]))];
  return { columns, cells: flat.map((row) => columns.map((name) => row.get(name) ?? '')) };
}

const q = (text) => JSON.stringify(text);

function python({ path, lines }, { delimiter, mark }, nested) {
  const read = lines
    ? '    rows = [json.loads(line) for line in source if line.strip()]'
    : path === null
      ? '    rows = [json.load(source)]'
      : `    rows = json.load(source)${path.map((key) => `[${q(key)}]`).join('')}`;
  const flat = nested
    ? `

def flatten(row, prefix=""):
    out = {}
    for key, value in row.items():
        if isinstance(value, dict) and value:
            out.update(flatten(value, f"{prefix}{key}."))
        else:
            out[prefix + key] = cell(value)
    return out
`
    : '';
  const list = nested
    ? `    if isinstance(value, list) and not any(isinstance(item, (dict, list)) for item in value):
        return "; ".join(cell(item) for item in value)
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
`
    : '';
  return `import csv
import json


def cell(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return str(value).lower()
${list}    return str(value)
${flat}

with open("data.json", encoding="utf-8-sig") as source:
${read}

table = [${nested ? 'flatten(row)' : '{key: cell(value) for key, value in row.items()}'} for row in rows]
columns = list(dict.fromkeys(key for row in table for key in row))

with open("data.csv", "w", encoding="${mark ? 'utf-8-sig' : 'utf-8'}", newline="") as target:
    writer = csv.DictWriter(target, fieldnames=columns, restval=""${delimiter === ',' ? '' : `, delimiter=${q(delimiter)}`})
    writer.writeheader()
    writer.writerows(table)

print(f"{len(table)} rows, {len(columns)} columns")
`;
}

function node({ path, lines }, { delimiter, mark }, nested) {
  const read = lines
    ? 'const rows = text.split("\\n").filter((line) => line.trim()).map((line) => JSON.parse(line));'
    : path === null
      ? 'const rows = [JSON.parse(text)];'
      : `const rows = JSON.parse(text)${path.map((key) => `[${q(key)}]`).join('')};`;
  const list = nested
    ? `  if (Array.isArray(value) && !value.some((item) => item && typeof item === "object")) return value.map(cell).join("; ");
  if (typeof value === "object") return JSON.stringify(value);
`
    : '';
  const flat = nested
    ? `
function flatten(row, prefix = "", out = new Map()) {
  for (const [key, value] of Object.entries(row)) {
    const inside = value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length;
    if (inside) flatten(value, \`\${prefix}\${key}.\`, out);
    else out.set(prefix + key, cell(value));
  }
  return out;
}
`
    : '';
  const special = delimiter === '\t' ? '["\\t\\r\\n]' : `["${delimiter}\\r\\n]`;
  return `import { readFileSync, writeFileSync } from "node:fs";

function cell(value) {
  if (value === null || value === undefined) return "";
${list}  return String(value);
}
${flat}
const quote = (text) => (/${special}/.test(text) ? \`"\${text.replaceAll('"', '""')}"\` : text);

const text = readFileSync("data.json", "utf8").replace(/^\\uFEFF/, "");
${read}
const table = rows.map((row) => ${nested ? 'flatten(row)' : 'new Map(Object.entries(row).map(([key, value]) => [key, cell(value)]))'});
const columns = [...new Set(table.flatMap((row) => [...row.keys()]))];
const lines = [columns, ...table.map((row) => columns.map((name) => row.get(name) ?? ""))];

writeFileSync("data.csv", ${mark ? '"\\uFEFF" + ' : ''}lines.map((line) => line.map(quote).join(${q(delimiter)})).join("\\r\\n") + "\\r\\n");
console.log(\`\${table.length} rows, \${columns.length} columns\`);
`;
}

function jq({ path, lines }, { delimiter, mark }, nested) {
  const from = lines ? '.' : path === null ? '[.]' : path.length ? path.reduce((text, key, i) => `${text}${i ? '' : '.'}[${q(key)}]`, '') : '.';
  const special = delimiter === '\t' ? '[\\"\\t\\r\\n]' : `[\\"${delimiter}\\r\\n]`;
  const cellDef = nested
    ? `def cell:
  if type == "array" and all(.[]; type != "object" and type != "array") then map(. // (if . == false then . else "" end) | tostring) | join("; ")
  elif type == "object" or type == "array" then tojson
  else . end;
def flat($prefix):
  to_entries[] | ($prefix + .key) as $key
  | if (.value | type) == "object" and .value != {} then .value | flat($key + ".")
    else {key: $key, value: (.value | cell)} end;
`
    : '';
  const script = `${cellDef}def quote: if . == null then "" else tostring end
  | if test("${special}") then "\\"" + gsub("\\""; "\\"\\"") + "\\"" else . end;
def line: map(quote) | join(${q(delimiter)});
[${from}[] | [${nested ? 'flat("")' : 'to_entries[]'}] | from_entries] as $table
| (reduce ($table[] | keys_unsorted[]) as $key ({}; .[$key] = true) | keys_unsorted) as $columns
| ($columns | line), ($table[] | [.[$columns[]]] | line)`;
  const shell = script.replaceAll("'", "'\\''");
  const run = `jq -r${lines ? 's' : ''} '\n${shell}\n' data.json`;
  return mark ? `{ printf '\\357\\273\\277'; ${run}; } > data.csv\n` : `${run} > data.csv\n`;
}

export const LANGUAGES = {
  python: { label: 'Python', file: 'convert.py', run: 'python3 convert.py', write: python },
  node: { label: 'Node.js', file: 'convert.mjs', run: 'node convert.mjs', write: node },
  jq: { label: 'jq in a shell', file: '', run: '', write: jq },
};

export function script(language, document, options) {
  return LANGUAGES[language].write(document, options, isNested(document.rows));
}
