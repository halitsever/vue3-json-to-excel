<script setup>
import { computed, ref, watch } from 'vue';
import * as XLSX from 'xlsx';
import Vue3JsonToExcel from 'vue3-json-to-excel';
import { columnsOf, hasNestedLists, isGstReturn, sheetNames, toTables, withGstLabels } from './json-tables.mjs';

const SAMPLE = `[
  {
    "order": 1001,
    "customer": "Acme Ltd",
    "total": 249.9,
    "paid": true,
    "shipping": { "city": "Berlin", "country": "DE" },
    "items": ["keyboard", "mouse"]
  },
  {
    "order": 1002,
    "customer": "Globex",
    "total": 89.5,
    "paid": false,
    "shipping": { "city": "Lyon", "country": "FR" },
    "items": ["monitor"]
  },
  {
    "order": 1003,
    "customer": "Initech",
    "total": 1200,
    "paid": true,
    "shipping": { "city": "Austin", "country": "US" },
    "items": []
  }
]`;

/** Made-up invoices in the shape of the GST portal's GSTR-1 file. */
const GST_SAMPLE = JSON.stringify(
  {
    gstin: '27AAAAA0000A1Z5',
    fp: '112026',
    b2b: [
      {
        ctin: '27BBBBB0000B1Z5',
        inv: [
          {
            inum: 'INV-001',
            idt: '05-11-2026',
            val: 17300,
            pos: '27',
            rchrg: 'N',
            inv_typ: 'R',
            itms: [
              { num: 1, itm_det: { rt: 18, txval: 10000, camt: 900, samt: 900, csamt: 0 } },
              { num: 2, itm_det: { rt: 5, txval: 5238.1, camt: 130.95, samt: 130.95, csamt: 0 } },
            ],
          },
        ],
      },
      {
        ctin: '29CCCCC0000C1Z5',
        inv: [
          {
            inum: 'INV-002',
            idt: '12-11-2026',
            val: 11800,
            pos: '29',
            rchrg: 'N',
            inv_typ: 'R',
            itms: [{ num: 1, itm_det: { rt: 18, txval: 10000, iamt: 1800, csamt: 0 } }],
          },
        ],
      },
    ],
    b2cs: [{ sply_ty: 'INTRA', pos: '27', typ: 'OE', rt: 5, txval: 4000, camt: 100, samt: 100, csamt: 0 }],
  },
  null,
  2
);

const PREVIEW_LIMIT = 50;

const source = ref(SAMPLE);
const fileName = ref('orders');
const dragging = ref(false);
const listsAsRows = ref(false);
const gstLabels = ref(true);
const active = ref(0);
const fileError = ref('');

const parsed = computed(() => {
  if (fileError.value) return { error: fileError.value };
  const text = source.value.trim();
  if (!text) return { error: 'Paste JSON above or upload a .json file.' };
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { error: `This is not valid JSON: ${e.message}` };
  }
  if (data === null || typeof data !== 'object') {
    return { error: 'Use a JSON object or an array of objects.' };
  }
  if (Array.isArray(data) && data.length === 0) return { error: 'The array is empty.' };
  return { data, nested: hasNestedLists(data), gst: isGstReturn(data) };
});

/** An object that wraps its lists would give a single row, so those start with the lists as rows. */
watch(
  () => Boolean(parsed.value.nested) && !Array.isArray(parsed.value.data),
  (wrapped) => (listsAsRows.value = wrapped)
);
watch([source, listsAsRows], () => (active.value = 0));
watch(source, () => (fileError.value = ''));

const result = computed(() => {
  const { data, nested, gst, error } = parsed.value;
  if (error) return { error };
  const tables = toTables(data, nested && listsAsRows.value);
  const names = sheetNames(tables.map((table) => table.name));
  return {
    data,
    tables: tables.map((table, i) => {
      const rows = nested && listsAsRows.value && gst && gstLabels.value ? withGstLabels(table.rows) : table.rows;
      return { name: names[i], rows, columns: columnsOf(rows) };
    }),
  };
});

const table = computed(() => result.value.tables?.[active.value] ?? result.value.tables?.[0]);

/** The component writes one sheet, so a workbook with lists as rows is built here. */
function downloadTables() {
  const book = XLSX.utils.book_new();
  result.value.tables.forEach(({ name, rows }) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name));
  XLSX.writeFile(book, `${downloadName.value}.xlsx`);
}

const downloadName = computed(() => fileName.value.trim().replace(/\.xlsx$/i, '') || 'output');

function cell(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

/** SheetJS reads ZIP containers for .xlsx, so the same reader opens a zipped .json file. */
function unzip(bytes) {
  let entries;
  try {
    entries = XLSX.CFB.read(bytes, { type: 'array' }).FileIndex;
  } catch {
    throw new Error('This ZIP file could not be read. Extract it and upload the .json file.');
  }
  const files = entries.filter((entry) => /\.json$/i.test(entry.name) && entry.content?.length);
  if (!files.length) throw new Error('There is no .json file in this ZIP.');
  if (files.length > 1) throw new Error(`This ZIP has ${files.length} .json files. Extract it and upload them one at a time.`);
  return new TextDecoder().decode(Uint8Array.from(files[0].content));
}

function useSample(text, name) {
  source.value = text;
  fileName.value = name;
}

async function load(file) {
  if (!file) return;
  fileName.value = file.name.replace(/\.[^.]+$/, '');
  try {
    source.value = /\.zip$/i.test(file.name) ? unzip(new Uint8Array(await file.arrayBuffer())) : await file.text();
    fileError.value = '';
  } catch (e) {
    fileError.value = e.message;
  }
}

function onPick(event) {
  load(event.target.files[0]);
  event.target.value = '';
}

function onDrop(event) {
  dragging.value = false;
  load(event.dataTransfer.files[0]);
}
</script>

<template>
  <div class="tool">
    <div class="tool-input">
      <div class="tool-bar">
        <label for="json-input" class="tool-label">JSON</label>
        <div class="tool-actions">
          <label class="btn btn-ghost">
            Upload
            <input type="file" accept=".json,.zip,application/json" class="visually-hidden" @change="onPick" />
          </label>
          <button type="button" class="btn btn-ghost" @click="useSample(SAMPLE, 'orders')">Sample</button>
          <button type="button" class="btn btn-ghost" @click="useSample(GST_SAMPLE, 'gstr1')">GST sample</button>
          <button type="button" class="btn btn-ghost" @click="source = ''">Clear</button>
        </div>
      </div>
      <textarea
        id="json-input"
        v-model="source"
        :class="{ dragging }"
        spellcheck="false"
        autocomplete="off"
        placeholder='[{ "name": "Ada", "city": "London" }]'
        @dragover.prevent="dragging = true"
        @dragleave="dragging = false"
        @drop.prevent="onDrop"
      ></textarea>
      <p class="tool-hint">Drop a .json file on the box, or a .zip with one inside.</p>
    </div>

    <div class="tool-output">
      <div class="tool-bar">
        <div class="tool-file">
          <label for="file-name" class="tool-label">File name</label>
          <input id="file-name" v-model="fileName" type="text" spellcheck="false" />
          <span class="tool-ext">.xlsx</span>
        </div>
        <Vue3JsonToExcel
          v-if="!result.error && !listsAsRows"
          class="btn btn-primary"
          :json-data="result.data"
          :file-name="downloadName"
          button-text="Download .xlsx"
        />
        <button v-else-if="!result.error" type="button" class="btn btn-primary" @click="downloadTables">Download .xlsx</button>
        <span v-else class="btn btn-primary is-disabled" aria-disabled="true">Download .xlsx</span>
      </div>

      <p v-if="result.error" class="tool-status is-error" role="status">{{ result.error }}</p>
      <template v-else>
        <div v-if="parsed.nested" class="tool-lists">
          <label class="tool-check">
            <input v-model="listsAsRows" type="checkbox" />
            <span>One row per list item, each list on its own sheet</span>
          </label>
          <label v-if="parsed.gst && listsAsRows" class="tool-check">
            <input v-model="gstLabels" type="checkbox" />
            <span>Readable GST column names</span>
          </label>
        </div>
        <div v-if="result.tables.length > 1" class="tool-sheets" role="group" aria-label="Sheets">
          <button
            v-for="(sheet, i) in result.tables"
            :key="sheet.name"
            type="button"
            class="btn"
            :aria-pressed="sheet === table"
            @click="active = i"
          >
            {{ sheet.name }}
          </button>
        </div>
        <p class="tool-status" role="status">
          {{ table.rows.length }} {{ table.rows.length === 1 ? 'row' : 'rows' }},
          {{ table.columns.length }} {{ table.columns.length === 1 ? 'column' : 'columns' }}<span
            v-if="table.rows.length > PREVIEW_LIMIT"
          >. Showing the first {{ PREVIEW_LIMIT }}.</span>
        </p>
        <div class="table-wrap">
          <table class="preview">
            <thead>
              <tr>
                <th v-for="column in table.columns" :key="column">{{ column }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in table.rows.slice(0, PREVIEW_LIMIT)" :key="i">
                <td v-for="column in table.columns" :key="column" :class="{ num: typeof row[column] === 'number' }">
                  {{ cell(row[column]) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>
  </div>
</template>
