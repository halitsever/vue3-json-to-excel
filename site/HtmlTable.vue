<script setup>
import { computed, ref, shallowRef } from 'vue';
import { gridOf, readHtmlTables, toHtml, toJson } from './html-table.mjs';
import { readTable, toCsv, toMarkdown } from './tables.mjs';

const SAMPLE = `<table class="tbl" style="width:100%">
  <caption>Opening hours</caption>
  <tr><th>Shop</th><th>Day</th><th>Open</th><th>Close</th></tr>
  <tr><td rowspan="2"><b>Main St.</b></td><td>Mon to Fri</td><td>09:00</td><td>18:00</td></tr>
  <tr><td>Saturday</td><td>10:00</td><td>14:00</td></tr>
  <tr><td>Harbor &amp; Pier</td><td>Every day</td><td colspan="2">Open 24 hours</td></tr>
</table>`;
const MAX_PREVIEW = 50;
const MAX_OUTPUT = 200000;
const FORMATS = { csv: 'CSV', md: 'Markdown', json: 'JSON', html: 'Clean HTML' };

const source = shallowRef(SAMPLE);
const chosen = ref(0);
const format = ref('csv');
const header = ref(true);
const repeat = ref(true);
const fileName = ref('table');
const dragging = ref(false);
const copied = ref(false);

const isHtml = computed(() => /<t(able|r|d|h)[\s>]/i.test(source.value));
const tables = computed(() => (isHtml.value ? readHtmlTables(source.value) : []));
const index = computed(() => (chosen.value < tables.value.length ? chosen.value : 0));
const cells = computed(() => tables.value[index.value]?.cells ?? []);
const merged = computed(() => cells.value.some((row) => row.some((c) => c.colspan > 1 || c.rowspan !== 1)));
const rows = computed(() => {
  if (isHtml.value) return gridOf(cells.value, repeat.value);
  if (!source.value.trim() || source.value.trim().startsWith('<')) return [];
  const read = readTable(source.value).rows;
  return gridOf(read.map((row) => row.map((text) => ({ text }))));
});
const output = computed(() => {
  if (!rows.value.length) return '';
  if (format.value === 'md') return toMarkdown(header.value ? rows.value : [rows.value[0].map(() => ''), ...rows.value]);
  if (format.value === 'json') return toJson(rows.value, header.value);
  if (format.value === 'html') return toHtml(rows.value, header.value);
  return toCsv(rows.value);
});
const shown = computed(() => (output.value.length > MAX_OUTPUT ? output.value.slice(0, MAX_OUTPUT) + '\n…' : output.value));
const body = computed(() => (header.value ? rows.value.slice(1) : rows.value));

/** A table copied from a web page or from Excel is on the clipboard as HTML as well. */
function onPaste(event) {
  const html = event.clipboardData?.getData('text/html') ?? '';
  const text = event.clipboardData?.getData('text/plain') ?? '';
  if (!/<table[\s>]/i.test(html) || /<t(able|r)[\s>]/i.test(text)) return;
  event.preventDefault();
  source.value = html.match(/<table[\s\S]*<\/table>/i)?.[0] ?? html;
  chosen.value = 0;
}

async function load(file) {
  if (!file) return;
  source.value = await file.text();
  fileName.value = file.name.replace(/\.\w+$/, '');
  chosen.value = 0;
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
  await navigator.clipboard.writeText(output.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}

function download() {
  /** Excel reads a CSV as UTF-8 only with this mark. */
  const mark = format.value === 'csv' ? '\uFEFF' : '';
  const url = URL.createObjectURL(new Blob([mark + output.value], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.value}.${format.value}`;
  a.click();
  URL.revokeObjectURL(url);
}

async function downloadExcel() {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows.value), 'Table');
  XLSX.writeFile(book, `${fileName.value}.xlsx`);
}
</script>

<template>
  <div class="tool tool-single">
    <div class="tool-options">
      <label class="tool-select">
        <span class="tool-label">Convert to</span>
        <select v-model="format">
          <option v-for="(label, key) in FORMATS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <label v-if="tables.length > 1" class="tool-select">
        <span class="tool-label">Table</span>
        <select :value="index" @change="chosen = Number($event.target.value)">
          <option v-for="(table, i) in tables" :key="i" :value="i">{{ table.name }} ({{ table.cells.length }} {{ table.cells.length === 1 ? 'row' : 'rows' }})</option>
        </select>
      </label>
      <label class="tool-check"><input v-model="header" type="checkbox" /><span>The first row is a header</span></label>
      <label v-if="merged" class="tool-check"><input v-model="repeat" type="checkbox" /><span>Repeat the value of merged cells</span></label>
    </div>
    <div class="tool-pair">
      <div>
        <div class="tool-bar">
          <label for="table-input" class="tool-label">HTML or copied table</label>
          <div class="tool-actions">
            <label class="btn btn-ghost">
              Open file
              <input type="file" accept=".html,.htm,.csv,.tsv,.md,.txt" class="visually-hidden" @change="onPick" />
            </label>
            <button type="button" class="btn btn-ghost" @click="source = ''">Clear</button>
          </div>
        </div>
        <textarea
          id="table-input"
          v-model="source"
          :class="{ dragging }"
          spellcheck="false"
          autocomplete="off"
          @paste="onPaste"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent="onDrop"
        ></textarea>
      </div>
      <div>
        <div class="tool-bar">
          <span class="tool-label">{{ FORMATS[format] }}</span>
          <div class="tool-actions">
            <button type="button" class="btn btn-ghost" :disabled="!rows.length" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
            <button type="button" class="btn btn-ghost" :disabled="!rows.length" @click="downloadExcel">.xlsx</button>
            <button type="button" class="btn btn-primary" :class="{ 'is-disabled': !rows.length }" :disabled="!rows.length" @click="download">Download .{{ format }}</button>
          </div>
        </div>
        <textarea readonly spellcheck="false" :aria-label="`${FORMATS[format]} output`" :value="shown"></textarea>
      </div>
    </div>
    <p v-if="source.trim() && !rows.length" class="tool-status is-error" role="alert">There is no table in this text. Copy the table from the page as you see it, not from its source. Tables built from div tags can't be converted.</p>
    <div v-else-if="rows.length">
      <p class="tool-hint">{{ body.length }} {{ body.length === 1 ? 'row' : 'rows' }}, {{ rows[0].length }} {{ rows[0].length === 1 ? 'column' : 'columns' }}.</p>
      <div class="table-wrap">
        <table>
          <thead v-if="header"><tr><th v-for="(name, c) in rows[0]" :key="c" scope="col">{{ name }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, r) in body.slice(0, MAX_PREVIEW)" :key="r"><td v-for="(value, c) in row" :key="c">{{ value }}</td></tr>
          </tbody>
        </table>
      </div>
      <p v-if="body.length > MAX_PREVIEW" class="tool-hint">The preview shows {{ MAX_PREVIEW }} rows. The file has all of them.</p>
    </div>
  </div>
</template>
