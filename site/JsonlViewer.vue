<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import * as XLSX from 'xlsx';
import { toRows } from 'vue3-json-to-excel';
import { asRecord, fitCells, readJsonl } from './jsonl.mjs';
import { columnsOf } from './json-tables.mjs';

const SAMPLE = `{"id": 1, "event": "signup", "user": {"name": "Ada", "city": "London"}, "plan": "pro"}
{"id": 2, "event": "login", "user": {"name": "Linus", "city": "Helsinki"}}
{"id": 3, "event": "upgrade", "user": {"name": "Grace", "city": "New York"}, "plan": "team"},
{"id": 4, "event": "login", "user": {"name": "Ada", "city": "London"}}`;

const PAGE = 25;
const EXCEL_ROWS = 1048575;

const pasted = ref(SAMPLE);
/** A dropped file is not put into the text box: a browser gets slow when it has to lay out millions of characters. */
const file = shallowRef(null);
const reading = ref(false);
const dragging = ref(false);
const view = ref('records');
const query = ref('');
const page = ref(1);
const notice = ref('');

const result = shallowRef(readJsonl(SAMPLE));
watch(pasted, (text) => {
  if (!file.value) result.value = readJsonl(text);
});
watch([result, query, view], () => (page.value = 1));
watch(result, () => (notice.value = ''));

const matches = computed(() => {
  const q = query.value.trim().toLowerCase();
  return q ? result.value.lines.filter((l) => l.raw.toLowerCase().includes(q)) : result.value.lines;
});
const pages = computed(() => Math.max(1, Math.ceil(matches.value.length / PAGE)));
const shown = computed(() => matches.value.slice((page.value - 1) * PAGE, page.value * PAGE));
const table = computed(() => {
  const rows = toRows(shown.value.map((l) => asRecord(l.raw)));
  return { rows, columns: columnsOf(rows) };
});
const empty = computed(() => !result.value.lines.length && !result.value.errors.length);

const count = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const pretty = (raw) => JSON.stringify(JSON.parse(raw), null, 2);
const cell = (value) => {
  const text = value === undefined || value === null ? '' : String(value);
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
};

async function load(picked) {
  if (!picked) return;
  reading.value = true;
  /** Lets the browser paint "Reading" before a big file blocks the page. */
  await new Promise((resolve) => setTimeout(resolve, 30));
  try {
    const text = await picked.text();
    file.value = { name: picked.name, size: picked.size };
    query.value = '';
    result.value = readJsonl(text);
  } finally {
    reading.value = false;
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

function paste(text) {
  file.value = null;
  query.value = '';
  pasted.value = text;
  result.value = readJsonl(text);
}

const baseName = computed(() => (file.value ? file.value.name.replace(/\.[^.]+$/, '') : 'records'));

function save(content, extension, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = baseName.value + extension;
  a.click();
  URL.revokeObjectURL(url);
}

/** Every download holds what the search found, or all records without a search. */
function download(kind) {
  notice.value = '';
  const lines = matches.value;
  if (kind === 'jsonl') return save(`${lines.map((l) => l.raw).join('\n')}\n`, '.jsonl', 'application/jsonl');
  if (kind === 'json') return save(`[\n${lines.map((l) => l.raw).join(',\n')}\n]\n`, '.json', 'application/json');
  const rows = toRows(lines.map((l) => asRecord(l.raw)));
  if (kind === 'csv') return save(`\uFEFF${XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows))}`, '.csv', 'text/csv;charset=utf-8');
  if (rows.length > EXCEL_ROWS) {
    notice.value = 'An Excel sheet ends at 1,048,576 rows. Search for a part of the records, or download CSV.';
    return;
  }
  const { rows: fitted, cut } = fitCells(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(fitted), 'Records');
  XLSX.writeFile(book, `${baseName.value}.xlsx`);
  if (cut) notice.value = `${count(cut, 'cell was', 'cells were')} longer than Excel allows and got cut at 32,767 characters. CSV and JSON keep the full text.`;
}
</script>

<template>
  <div class="tool jsonl" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop">
    <div>
      <div class="tool-bar">
        <label for="jsonl-input" class="tool-label">JSONL</label>
        <div class="tool-actions">
          <label class="btn btn-primary">
            Open a file
            <input type="file" accept=".jsonl,.ndjson,.json,.txt,.log" class="visually-hidden" @change="onPick" />
          </label>
          <button type="button" class="btn btn-ghost" @click="paste(SAMPLE)">Sample</button>
          <button type="button" class="btn btn-ghost" @click="paste('')">Clear</button>
        </div>
      </div>
      <p v-if="file" class="jsonl-file">
        <strong>{{ file.name }}</strong>, {{ (file.size / 1e6).toFixed(file.size < 1e6 ? 2 : 1) }} MB
      </p>
      <textarea
        v-else
        id="jsonl-input"
        v-model="pasted"
        spellcheck="false"
        autocomplete="off"
        wrap="off"
        placeholder='{"name": "Ada", "city": "London"}'
      ></textarea>
      <p class="tool-hint">You can also drop a file here. It is read in your browser and not uploaded.</p>
    </div>

    <p v-if="reading" class="tool-status" role="status">Reading the file…</p>
    <p v-else-if="empty" class="tool-status" role="status">Open a .jsonl or .ndjson file, or paste lines above.</p>
    <template v-else>
      <p class="tool-status" role="status">
        {{ count(result.lines.length, 'record', 'records') }}<template v-if="result.errors.length">, {{ count(result.errors.length, 'line', 'lines') }} with an error</template><template v-if="result.blank">, {{ count(result.blank, 'empty line', 'empty lines') }}</template>.
        <template v-if="result.wasJson">This is normal JSON. Download it as JSONL to get one record per line.</template>
      </p>

      <details v-if="result.errors.length" class="jsonl-errors" open>
        <summary>Lines with an error</summary>
        <ul>
          <li v-for="e in result.errors.slice(0, 20)" :key="e.number">
            <strong>Line {{ e.number.toLocaleString('en-US') }}.</strong> {{ e.hint || e.message }}
            <code>{{ e.raw.length > 120 ? `${e.raw.slice(0, 60)} … ${e.raw.slice(-50)}` : e.raw }}</code>
            <small v-if="e.hint">{{ e.message }}</small>
          </li>
        </ul>
        <p v-if="result.errors.length > 20">And {{ count(result.errors.length - 20, 'more line', 'more lines') }}.</p>
      </details>

      <div v-if="result.lines.length" class="jsonl-controls">
        <label class="jsonl-search">
          <span class="tool-label">Search</span>
          <input v-model="query" type="search" spellcheck="false" placeholder="Any text or key" />
        </label>
        <fieldset class="jsonl-view">
          <legend class="visually-hidden">View</legend>
          <label><input v-model="view" type="radio" value="records" /> Records</label>
          <label><input v-model="view" type="radio" value="table" /> Table</label>
        </fieldset>
      </div>

      <template v-if="matches.length">
        <ol v-if="view === 'records'" class="jsonl-records">
          <li v-for="l in shown" :key="l.number">
            <span>{{ result.wasJson ? 'Record' : 'Line' }} {{ l.number.toLocaleString('en-US') }}</span>
            <pre>{{ pretty(l.raw) }}</pre>
          </li>
        </ol>
        <div v-else class="jsonl-table" tabindex="0" role="region" aria-label="Records as a table">
          <table>
            <thead><tr><th>#</th><th v-for="c in table.columns" :key="c">{{ c }}</th></tr></thead>
            <tbody>
              <tr v-for="(row, i) in table.rows" :key="shown[i].number"><td>{{ shown[i].number }}</td><td v-for="c in table.columns" :key="c">{{ cell(row[c]) }}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="jsonl-pager">
          <button type="button" class="btn btn-ghost" :disabled="page === 1" @click="page--">Previous</button>
          <span>Page {{ page.toLocaleString('en-US') }} of {{ pages.toLocaleString('en-US') }}<template v-if="query">, {{ count(matches.length, 'match', 'matches') }}</template></span>
          <button type="button" class="btn btn-ghost" :disabled="page === pages" @click="page++">Next</button>
        </div>
        <div class="jsonl-save">
          <span class="tool-label">Download {{ query ? 'the matches' : 'the valid records' }} as</span>
          <button type="button" class="btn btn-ghost" @click="download('xlsx')">Excel</button>
          <button type="button" class="btn btn-ghost" @click="download('csv')">CSV</button>
          <button type="button" class="btn btn-ghost" @click="download('json')">JSON</button>
          <button type="button" class="btn btn-ghost" @click="download('jsonl')">JSONL</button>
        </div>
        <p v-if="notice" class="tool-status" role="status">{{ notice }}</p>
      </template>
      <p v-else-if="query" class="tool-status">No record contains "{{ query }}".</p>
    </template>
  </div>
</template>
