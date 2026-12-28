<script setup>
import { computed, ref } from 'vue';
import { readTable, toMarkdown } from './tables.mjs';

const SAMPLE = `Command,What it does,Since
git switch,Changes the branch,2.23
git restore,Brings files back,2.23
git log | less,Pages through the history,`;
const ALIGNS = [
  { value: '', label: 'Default' },
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];
const MAX_PREVIEW = 100;

const source = ref(SAMPLE);
const chosen = ref({});
const padded = ref(true);
const message = ref('');
const dragging = ref(false);
const copied = ref(false);

const table = computed(() => readTable(source.value));
const columns = computed(() => Math.max(0, ...table.value.rows.map((row) => row.length)));
const aligns = computed(() => Array.from({ length: columns.value }, (_, i) => chosen.value[i] ?? table.value.aligns[i] ?? ''));
const markdown = computed(() => toMarkdown(table.value.rows, aligns.value, padded.value));
const cells = (row) => Array.from({ length: columns.value }, (_, i) => row[i] ?? '');

function setSource(text) {
  source.value = text;
  chosen.value = {};
  message.value = '';
}

async function load(file) {
  if (!file) return;
  try {
    if (!/\.(xlsx|xls|ods)$/i.test(file.name)) return setSource(await file.text());
    /** SheetJS is large, so it is only loaded for spreadsheet files. */
    const XLSX = await import('xlsx');
    const book = XLSX.read(await file.arrayBuffer());
    setSource(XLSX.utils.sheet_to_csv(book.Sheets[book.SheetNames[0]], { FS: '\t', blankrows: false }));
    if (book.SheetNames.length > 1) message.value = `Only the first sheet, ${book.SheetNames[0]}, was read.`;
  } catch {
    message.value = 'This file could not be read. Try a .csv or .xlsx file.';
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

async function copy() {
  await navigator.clipboard.writeText(markdown.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}
</script>

<template>
  <div class="tool tool-single">
    <div class="tool-pair">
      <div>
        <div class="tool-bar">
          <label for="table-input" class="tool-label">CSV, Excel cells or a Markdown table</label>
          <div class="tool-actions">
            <label class="btn btn-ghost">
              Open file
              <input type="file" accept=".csv,.tsv,.txt,.md,.xlsx,.xls,.ods" class="visually-hidden" @change="onPick" />
            </label>
            <button type="button" class="btn btn-ghost" @click="setSource('')">Clear</button>
          </div>
        </div>
        <textarea
          id="table-input"
          v-model="source"
          :class="{ dragging }"
          spellcheck="false"
          autocomplete="off"
          placeholder="Name,City"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent="onDrop"
        ></textarea>
      </div>
      <div>
        <div class="tool-bar">
          <span class="tool-label">Markdown</span>
          <div class="tool-actions">
            <button type="button" class="btn btn-primary" :class="{ 'is-disabled': !markdown }" :disabled="!markdown" @click="copy">
              {{ copied ? 'Copied' : 'Copy Markdown' }}
            </button>
          </div>
        </div>
        <textarea readonly spellcheck="false" aria-label="Markdown output" :value="markdown"></textarea>
      </div>
    </div>
    <p v-if="message" class="tool-status" role="status">{{ message }}</p>
    <div>
      <label class="tool-check"><input v-model="padded" type="checkbox" /><span>Line up the columns with spaces</span></label>
      <div v-if="columns" class="table-wrap md-preview">
        <table>
          <thead>
            <tr>
              <th v-for="(name, i) in cells(table.rows[0])" :key="i" scope="col" :style="{ textAlign: aligns[i] || 'left' }">
                <span>{{ name }}</span>
                <select :value="aligns[i]" :aria-label="`Alignment of column ${i + 1}`" @change="chosen = { ...chosen, [i]: $event.target.value }">
                  <option v-for="a in ALIGNS" :key="a.label" :value="a.value">{{ a.label }}</option>
                </select>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, r) in table.rows.slice(1, MAX_PREVIEW + 1)" :key="r">
              <td v-for="(value, i) in cells(row)" :key="i" :style="{ textAlign: aligns[i] || 'left' }">{{ value }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="table.rows.length > MAX_PREVIEW + 1" class="tool-hint">The preview shows {{ MAX_PREVIEW }} rows. The Markdown has all {{ table.rows.length - 1 }}.</p>
    </div>
  </div>
</template>
