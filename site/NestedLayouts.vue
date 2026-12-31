<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import * as XLSX from 'xlsx';
import { columnsOf, sheetNames, toTables } from './json-tables.mjs';
import { toLinkedTables } from './linked-tables.mjs';

const SAMPLE = `[
  {
    "id": 1001,
    "customer": { "name": "Ada", "city": "Berlin" },
    "total": 87.3,
    "items": [
      { "sku": "LMP-1", "qty": 2 },
      { "sku": "CBL-3", "qty": 1 }
    ]
  },
  {
    "id": 1002,
    "customer": { "name": "Leo", "city": "Lyon" },
    "total": 189,
    "items": [{ "sku": "MON-7", "qty": 1 }]
  }
]`;
const LAYOUTS = [
  ['cell', 'One row per record'],
  ['rows', 'One row per list item'],
  ['linked', 'Separate sheets, linked by ID'],
];
const LIMIT = 30;

const source = shallowRef(SAMPLE);
const layout = ref('linked');
const active = ref(0);

const result = computed(() => {
  if (!source.value.trim()) return { error: 'Paste JSON above.' };
  let data;
  try {
    data = JSON.parse(source.value.replace(/^\uFEFF/, ''));
  } catch (e) {
    return { error: `This is not valid JSON: ${e.message}` };
  }
  if (data === null || typeof data !== 'object' || !Object.keys(data).length) return { error: 'Use an object or a list with at least one record.' };
  const tables = layout.value === 'linked' ? toLinkedTables(data) : toTables(data, layout.value === 'rows');
  const names = sheetNames(tables.map((table) => table.name));
  return { tables: tables.map(({ rows }, i) => ({ name: names[i], rows, columns: columnsOf(rows) })) };
});
const table = computed(() => result.value.tables?.[active.value] ?? result.value.tables?.[0]);
watch([source, layout], () => (active.value = 0));

const cell = (value) => (value === undefined || value === null ? '' : String(value));

function download() {
  const book = XLSX.utils.book_new();
  result.value.tables.forEach(({ name, rows }) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name));
  XLSX.writeFile(book, 'nested.xlsx');
}
</script>

<template>
  <div class="tool tool-single layouts">
    <div>
      <div class="tool-bar">
        <label for="nested-json" class="tool-label">Nested JSON</label>
        <div class="tool-actions"><button type="button" class="btn btn-ghost" @click="source = ''">Clear</button></div>
      </div>
      <textarea id="nested-json" v-model="source" spellcheck="false" autocomplete="off"></textarea>
      <fieldset class="tool-targets">
        <legend class="tool-label">Layout</legend>
        <label v-for="[id, name] in LAYOUTS" :key="id" class="tool-check"><input v-model="layout" type="radio" name="layout" :value="id" /><span>{{ name }}</span></label>
      </fieldset>
      <p v-if="result.error" class="tool-status is-error" role="status">{{ result.error }}</p>
      <template v-else>
        <div class="tool-bar">
          <div class="tool-sheets" role="group" aria-label="Sheets">
            <button v-for="(sheet, i) in result.tables" :key="sheet.name" type="button" class="btn" :aria-pressed="sheet === table" @click="active = i">{{ sheet.name }}</button>
          </div>
          <button type="button" class="btn btn-primary" @click="download">Download .xlsx</button>
        </div>
        <div class="table-wrap" tabindex="0" role="region" aria-label="Preview">
          <table class="preview">
            <thead><tr><th v-for="column in table.columns" :key="column">{{ column }}</th></tr></thead>
            <tbody>
              <tr v-for="(row, i) in table.rows.slice(0, LIMIT)" :key="i">
                <td v-for="column in table.columns" :key="column" :class="{ num: typeof row[column] === 'number' }">{{ cell(row[column]) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="tool-hint">{{ table.rows.length }} {{ table.rows.length === 1 ? 'row' : 'rows' }}<template v-if="table.rows.length > LIMIT">, the first {{ LIMIT }} are shown</template>. Your data stays in the browser.</p>
      </template>
    </div>
  </div>
</template>
