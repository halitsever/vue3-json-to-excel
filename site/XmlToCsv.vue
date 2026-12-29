<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import { excelChange, readDelimited, toCsv } from './tables.mjs';
import { parseXml, recordPaths, toRows, toXml } from './xml.mjs';

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<shop country="US">
  <order id="1001">
    <customer><name>Ada Park</name><zip>02116</zip></customer>
    <item sku="LMP-1"><title>Desk lamp, black</title><qty>2</qty></item>
    <item sku="CBL-3"><title>USB cable</title><qty>1</qty></item>
  </order>
  <order id="1002">
    <customer><name>Leo Brandt</name><zip>10001</zip></customer>
    <item sku="MON-7"><title>Monitor 27" IPS</title><qty>1</qty></item>
  </order>
</shop>`;
const SAMPLE_CSV = 'sku,title,unit price\nLMP-1,"Desk lamp, black",39.90\nCBL-3,Cable & adapter,7.50';
const MAX_PREVIEW = 50;
const MAX_OUTPUT = 200000;

const mode = ref('csv');
const source = shallowRef(SAMPLE);
const chosen = ref('');
const parents = ref(false);
const delimiter = ref(',');
const bom = ref(true);
const rootName = ref('products');
const rowName = ref('product');
const fileName = ref('data');
const message = ref('');
const dragging = ref(false);
const copied = ref(false);

const parsed = computed(() => (mode.value === 'csv' ? parseXml(source.value) : { root: null, error: '' }));
const paths = computed(() => (parsed.value.root ? recordPaths(parsed.value.root) : []));
const path = computed(() => (paths.value.some((p) => p.path === chosen.value) ? chosen.value : paths.value[0]?.path ?? ''));
const rows = computed(() => {
  if (mode.value === 'xml') return readDelimited(source.value);
  return parsed.value.root ? toRows(parsed.value.root, path.value, { parents: parents.value }) : [];
});
const output = computed(() => (mode.value === 'xml' ? toXml(rows.value, rootName.value, rowName.value) : toCsv(rows.value, delimiter.value)));
const shown = computed(() => (output.value.length > MAX_OUTPUT ? output.value.slice(0, MAX_OUTPUT) + '\n…' : output.value));
const risky = computed(() => {
  if (mode.value === 'xml') return [];
  return rows.value.slice(1).flat().filter((v) => excelChange(v));
});
const extension = computed(() => (mode.value === 'xml' ? '.xml' : '.csv'));

watch(mode, (value) => {
  if (value === 'xml' && source.value === SAMPLE) source.value = SAMPLE_CSV;
  else if (value === 'csv' && source.value === SAMPLE_CSV) source.value = SAMPLE;
  message.value = '';
});

/** The first line of an XML file names its encoding, which file.text() ignores. */
async function readFile(file) {
  const buffer = await file.arrayBuffer();
  const head = new TextDecoder('latin1').decode(buffer.slice(0, 200));
  const mark = new Uint8Array(buffer.slice(0, 2));
  if (mark[0] === 0xff && mark[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (mark[0] === 0xfe && mark[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer);
  const name = head.match(/encoding=["']([\w-]+)["']/i)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(name).decode(buffer);
  } catch {
    return new TextDecoder().decode(buffer);
  }
}

async function load(file) {
  if (!file) return;
  mode.value = /\.(csv|tsv|txt)$/i.test(file.name) ? 'xml' : 'csv';
  source.value = await readFile(file);
  fileName.value = file.name.replace(/\.\w+$/, '');
  chosen.value = '';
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

function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const baseName = () => fileName.value.trim() || 'data';

function download() {
  const mark = mode.value === 'csv' && bom.value ? '\uFEFF' : '';
  save(new Blob([mark + output.value], { type: mode.value === 'xml' ? 'application/xml' : 'text/csv;charset=utf-8' }), baseName() + extension.value);
}

async function downloadExcel() {
  /** SheetJS is large, so it is only loaded when an Excel file is wanted. */
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows.value), 'Data');
  XLSX.writeFile(book, `${baseName()}.xlsx`);
}
</script>

<template>
  <div class="tool tool-single">
    <div class="tool-options">
      <label class="tool-select">
        <span class="tool-label">Convert</span>
        <select v-model="mode">
          <option value="csv">XML to CSV</option>
          <option value="xml">CSV to XML</option>
        </select>
      </label>
      <template v-if="mode === 'csv'">
        <label v-if="paths.length" class="tool-select">
          <span class="tool-label">One row per</span>
          <select :value="path" @change="chosen = $event.target.value">
            <option v-for="p in paths" :key="p.path" :value="p.path">{{ p.path.split('/').slice(-2).join(' / ') }} ({{ p.count }})</option>
          </select>
        </label>
        <label class="tool-select">
          <span class="tool-label">Delimiter</span>
          <select v-model="delimiter">
            <option value=",">Comma (,)</option>
            <option value=";">Semicolon (;)</option>
            <option value="&#9;">Tab</option>
          </select>
        </label>
        <label class="tool-check"><input v-model="parents" type="checkbox" /><span>Repeat the values of the parent in every row</span></label>
        <label class="tool-check"><input v-model="bom" type="checkbox" /><span>Add a UTF-8 mark for Excel</span></label>
      </template>
      <template v-else>
        <label class="tool-select"><span class="tool-label">Root tag</span><input v-model="rootName" type="text" spellcheck="false" /></label>
        <label class="tool-select"><span class="tool-label">Row tag</span><input v-model="rowName" type="text" spellcheck="false" /></label>
      </template>
    </div>
    <div class="tool-pair">
      <div>
        <div class="tool-bar">
          <label for="xml-input" class="tool-label">{{ mode === 'csv' ? 'XML' : 'CSV' }}</label>
          <div class="tool-actions">
            <label class="btn btn-ghost">
              Open file
              <input type="file" accept=".xml,.rss,.gpx,.kml,.csv,.tsv,.txt" class="visually-hidden" @change="onPick" />
            </label>
            <button type="button" class="btn btn-ghost" @click="source = ''">Clear</button>
          </div>
        </div>
        <textarea
          id="xml-input"
          v-model="source"
          :class="{ dragging }"
          spellcheck="false"
          autocomplete="off"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent="onDrop"
        ></textarea>
      </div>
      <div>
        <div class="tool-bar">
          <span class="tool-label">{{ mode === 'csv' ? 'CSV' : 'XML' }}</span>
          <div class="tool-actions">
            <button type="button" class="btn btn-ghost" :disabled="!rows.length" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
            <button v-if="mode === 'csv'" type="button" class="btn btn-ghost" :disabled="!rows.length" @click="downloadExcel">.xlsx</button>
            <button type="button" class="btn btn-primary" :class="{ 'is-disabled': !rows.length }" :disabled="!rows.length" @click="download">Download {{ extension }}</button>
          </div>
        </div>
        <textarea readonly spellcheck="false" :aria-label="mode === 'csv' ? 'CSV output' : 'XML output'" :value="shown"></textarea>
      </div>
    </div>
    <p v-if="parsed.error" class="tool-status is-error" role="alert">{{ parsed.error }}</p>
    <div v-else-if="rows.length">
      <p class="tool-hint">{{ rows.length - 1 }} {{ rows.length === 2 ? 'row' : 'rows' }}, {{ rows[0].length }} {{ rows[0].length === 1 ? 'column' : 'columns' }}.<template v-if="risky.length"> Excel may change {{ risky.length }} {{ risky.length === 1 ? 'value' : 'values' }}, such as <code>{{ risky[0] }}</code>. The .xlsx file keeps them.</template></p>
      <div v-if="mode === 'csv'" class="table-wrap">
        <table>
          <thead><tr><th v-for="name in rows[0]" :key="name" scope="col">{{ name }}</th></tr></thead>
          <tbody>
            <tr v-for="(row, r) in rows.slice(1, MAX_PREVIEW + 1)" :key="r"><td v-for="(value, c) in row" :key="c">{{ value }}</td></tr>
          </tbody>
        </table>
      </div>
      <p v-if="mode === 'csv' && rows.length > MAX_PREVIEW + 1" class="tool-hint">The preview shows {{ MAX_PREVIEW }} rows. The file has all of them.</p>
    </div>
  </div>
</template>
