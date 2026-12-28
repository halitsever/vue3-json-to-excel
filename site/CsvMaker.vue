<script setup>
import { computed, nextTick, ref } from 'vue';
import { excelChange, readDelimited, toCsv } from './tables.mjs';

const MAX_ROWS = 500;
const MAX_COLUMNS = 40;
const SAMPLE = [
  ['sku', 'product', 'price', 'zip'],
  ['00742', 'Desk lamp, black', '39.90', '02116'],
  ['00743', 'Monitor 27" IPS', '249.00', '10001'],
];
const DELIMITERS = [
  { value: ',', label: 'Comma (,)' },
  { value: ';', label: 'Semicolon (;)' },
  { value: '\t', label: 'Tab' },
];

const rows = ref(SAMPLE.map((row) => [...row]));
const delimiter = ref(',');
const bom = ref(true);
const quoteAll = ref(false);
const fileName = ref('products');
const message = ref('');
const copied = ref(false);
const grid = ref(null);

/** Empty rows and columns at the end are only there to type into. */
const filled = computed(() => {
  const width = Math.max(...rows.value.map((row) => row.findLastIndex((v) => v !== ''))) + 1;
  const height = rows.value.findLastIndex((row) => row.some((v) => v !== '')) + 1;
  return rows.value.slice(0, height).map((row) => row.slice(0, width));
});
const csv = computed(() => toCsv(filled.value, delimiter.value, quoteAll.value));
const extension = computed(() => (delimiter.value === '\t' ? '.tsv' : '.csv'));
const changes = computed(() =>
  filled.value.flatMap((row, r) => row.map((value, c) => ({ cell: columnName(c) + (r + 1), value, why: excelChange(value) }))).filter((x) => x.why),
);

function columnName(index) {
  return index < 26 ? String.fromCharCode(65 + index) : `A${String.fromCharCode(65 + index - 26)}`;
}

function resize(rowCount, columnCount) {
  rows.value = Array.from({ length: rowCount }, (_, r) => Array.from({ length: columnCount }, (_, c) => rows.value[r]?.[c] ?? ''));
}

function put(cells, top, left) {
  const height = top + cells.length;
  const width = left + Math.max(...cells.map((row) => row.length));
  if (height > MAX_ROWS || width > MAX_COLUMNS) {
    message.value = `This editor holds ${MAX_ROWS} rows and ${MAX_COLUMNS} columns. The pasted table is larger, so nothing was changed.`;
    return;
  }
  message.value = '';
  resize(Math.max(height, rows.value.length), Math.max(width, rows.value[0].length));
  cells.forEach((row, r) => row.forEach((value, c) => (rows.value[top + r][left + c] = value)));
}

/** Cells copied from Excel or Google Sheets arrive as tab separated text. One value is left to the browser. */
function onPaste(event, r, c) {
  const text = event.clipboardData.getData('text/plain');
  if (!/[\t\n\r]/.test(text.trim())) return;
  event.preventDefault();
  put(readDelimited(text), r, c);
}

async function focus(r, c) {
  await nextTick();
  grid.value.querySelector(`[data-cell="${r}-${c}"]`)?.focus();
}

function onEnter(r, c) {
  if (r === rows.value.length - 1 && r + 1 < MAX_ROWS) resize(r + 2, rows.value[0].length);
  focus(r + 1, c);
}

function clear() {
  rows.value = Array.from({ length: 4 }, () => Array(4).fill(''));
  message.value = '';
  focus(0, 0);
}

async function copy() {
  await navigator.clipboard.writeText(csv.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}

function download() {
  const blob = new Blob([(bom.value ? '\uFEFF' : '') + csv.value], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = (fileName.value.trim().replace(/\.(csv|tsv)$/i, '') || 'table') + extension.value;
  a.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="tool tool-single">
    <div>
      <div class="tool-bar">
        <span class="tool-label">Your table</span>
        <div class="tool-actions">
          <button type="button" class="btn btn-ghost" :disabled="rows.length >= MAX_ROWS" @click="resize(rows.length + 1, rows[0].length)">Add row</button>
          <button type="button" class="btn btn-ghost" :disabled="rows[0].length >= MAX_COLUMNS" @click="resize(rows.length, rows[0].length + 1)">Add column</button>
          <button type="button" class="btn btn-ghost" :disabled="rows.length < 2" @click="resize(rows.length - 1, rows[0].length)">Remove last row</button>
          <button type="button" class="btn btn-ghost" :disabled="rows[0].length < 2" @click="resize(rows.length, rows[0].length - 1)">Remove last column</button>
          <button type="button" class="btn btn-ghost" @click="clear">Clear</button>
        </div>
      </div>
      <div ref="grid" class="table-wrap">
        <table class="grid">
          <thead>
            <tr><th></th><th v-for="(_, c) in rows[0]" :key="c" scope="col">{{ columnName(c) }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="(row, r) in rows" :key="r">
              <th scope="row">{{ r + 1 }}</th>
              <td v-for="(_, c) in row" :key="c">
                <input
                  v-model="row[c]"
                  type="text"
                  spellcheck="false"
                  autocomplete="off"
                  :data-cell="`${r}-${c}`"
                  :aria-label="`Cell ${columnName(c)}${r + 1}`"
                  @paste="onPaste($event, r, c)"
                  @keydown.enter.prevent="onEnter(r, c)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="message" class="tool-status is-error" role="alert">{{ message }}</p>
      <p class="tool-hint">Row 1 is the header. Paste cells from Excel or Google Sheets into any cell. Enter goes down, Tab goes right.</p>

      <div class="tool-options">
        <label class="tool-select">
          <span class="tool-label">Delimiter</span>
          <select v-model="delimiter">
            <option v-for="d in DELIMITERS" :key="d.label" :value="d.value">{{ d.label }}</option>
          </select>
        </label>
        <label class="tool-check"><input v-model="quoteAll" type="checkbox" /><span>Put every value in quotes</span></label>
        <label class="tool-check"><input v-model="bom" type="checkbox" /><span>Add a UTF-8 mark so Excel shows accented letters correctly</span></label>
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
          <button type="button" class="btn btn-ghost" :disabled="!csv" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
          <button type="button" class="btn btn-primary" :class="{ 'is-disabled': !csv }" :disabled="!csv" @click="download">Download {{ extension }}</button>
        </div>
      </div>
      <textarea readonly spellcheck="false" aria-label="CSV output" :value="csv"></textarea>
      <div v-if="changes.length" class="note excel-note">
        <p><strong>Excel may change {{ changes.length }} {{ changes.length === 1 ? 'value' : 'values' }}</strong> if you open the file with a double click. The file itself is right.</p>
        <ul>
          <li v-for="x in changes.slice(0, 5)" :key="x.cell"><code>{{ x.value }}</code> in {{ x.cell }} {{ x.why }}</li>
          <li v-if="changes.length > 5">and {{ changes.length - 5 }} more</li>
        </ul>
        <p><a href="#excel">How to open it without changes</a></p>
      </div>
    </div>
  </div>
</template>
