<script setup>
import { computed, ref } from 'vue';
import * as XLSX from 'xlsx';
import { toRows } from 'vue3-json-to-excel';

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
    "customer": "Globex, Inc.",
    "total": 89.5,
    "paid": false,
    "shipping": { "city": "Lyon", "country": "FR" },
    "items": ["monitor"]
  }
]`;

const DELIMITERS = [
  { value: ',', label: 'Comma (,)' },
  { value: ';', label: 'Semicolon (;)' },
  { value: '\t', label: 'Tab' },
];

const source = ref(SAMPLE);
const fileName = ref('orders');
const delimiter = ref(',');
const bom = ref(true);
const dragging = ref(false);
const copied = ref(false);

const result = computed(() => {
  const text = source.value.trim();
  if (!text) return { error: 'Paste JSON above or upload a .json file.' };
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { error: `This is not valid JSON: ${e.message}` };
  }
  if (data === null || typeof data !== 'object') return { error: 'Use a JSON object or an array of objects.' };
  if (Array.isArray(data) && data.length === 0) return { error: 'The array is empty.' };
  /** Same flattening as the JSON to Excel download, so both files have the same columns. */
  const rows = toRows(data);
  const sheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(sheet, { FS: delimiter.value, blankrows: false });
  const columns = csv ? XLSX.utils.sheet_to_json(sheet, { header: 1 })[0]?.length ?? 0 : 0;
  return { csv, rows: rows.length, columns };
});

const downloadName = computed(() => fileName.value.trim().replace(/\.(csv|tsv)$/i, '') || 'output');
const extension = computed(() => (delimiter.value === '\t' ? '.tsv' : '.csv'));

async function load(file) {
  if (!file) return;
  source.value = await file.text();
  fileName.value = file.name.replace(/\.[^.]+$/, '');
}

function onPick(event) {
  load(event.target.files[0]);
  event.target.value = '';
}

function onDrop(event) {
  dragging.value = false;
  load(event.dataTransfer.files[0]);
}

async function copy() {
  if (result.value.error) return;
  await navigator.clipboard.writeText(result.value.csv);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}

/** The byte order mark is what makes Excel read the file as UTF-8 instead of the system code page. */
function download() {
  if (result.value.error) return;
  const blob = new Blob([(bom.value ? '﻿' : '') + result.value.csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadName.value + extension.value;
  a.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="tool">
    <div class="tool-input">
      <div class="tool-bar">
        <label for="json-input" class="tool-label">JSON</label>
        <div class="tool-actions">
          <label class="btn btn-ghost">
            Upload .json
            <input type="file" accept=".json,application/json" class="visually-hidden" @change="onPick" />
          </label>
          <button type="button" class="btn btn-ghost" @click="source = SAMPLE">Sample</button>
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
      <p class="tool-hint">You can also drop a .json file on the box.</p>
      <div class="tool-options">
        <label class="tool-select">
          <span class="tool-label">Delimiter</span>
          <select v-model="delimiter">
            <option v-for="d in DELIMITERS" :key="d.label" :value="d.value">{{ d.label }}</option>
          </select>
        </label>
        <label class="tool-check">
          <input v-model="bom" type="checkbox" />
          <span>Add a UTF-8 byte order mark so Excel shows accented letters correctly</span>
        </label>
      </div>
    </div>

    <div class="tool-output">
      <div class="tool-bar">
        <div class="tool-file">
          <label for="file-name" class="tool-label">File name</label>
          <input id="file-name" v-model="fileName" type="text" spellcheck="false" />
          <span class="tool-ext">{{ extension }}</span>
        </div>
        <div class="tool-actions">
          <button type="button" class="btn btn-ghost" :disabled="!!result.error" @click="copy">
            {{ copied ? 'Copied' : 'Copy' }}
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :class="{ 'is-disabled': result.error }"
            :disabled="!!result.error"
            @click="download"
          >
            Download {{ extension }}
          </button>
        </div>
      </div>
      <p v-if="result.error" class="tool-status is-error" role="status">{{ result.error }}</p>
      <p v-else class="tool-status" role="status">
        {{ result.rows }} {{ result.rows === 1 ? 'row' : 'rows' }}, {{ result.columns }}
        {{ result.columns === 1 ? 'column' : 'columns' }}
      </p>
      <textarea
        readonly
        spellcheck="false"
        aria-label="CSV output"
        :value="result.error ? '' : result.csv"
        placeholder="name,city"
      ></textarea>
    </div>
  </div>
</template>
