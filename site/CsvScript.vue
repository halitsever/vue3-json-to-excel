<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import { isNested, LANGUAGES, readRows, script, toTable } from './csv-script.mjs';

const SAMPLE = `{
  "orders": [
    { "id": 1001, "customer": { "name": "Ada", "zip": "02116" }, "tags": ["new", "gift"] },
    { "id": 1002, "customer": { "name": "Leo, Jr." }, "paid": true }
  ]
}`;
const ROWS = 5;

const source = shallowRef(SAMPLE);
const language = ref('python');
const delimiter = ref(',');
const mark = ref(false);
const copied = ref(false);
const message = ref('');

const found = computed(() => readRows(source.value));
const table = computed(() => (found.value.error ? null : toTable(found.value.rows)));
const code = computed(() => (found.value.error ? '' : script(language.value, found.value, { delimiter: delimiter.value, mark: mark.value })));
const where = computed(() => {
  const { path, lines } = found.value;
  if (lines) return 'JSON Lines, one row per line';
  if (path === null) return 'one record, so one row';
  return path.length ? `rows from ${path.join(' › ')}` : 'rows from the list at the top';
});

watch([code, source], () => {
  copied.value = false;
  message.value = '';
});

async function copy() {
  try {
    await navigator.clipboard.writeText(code.value);
    copied.value = true;
  } catch {
    message.value = "The browser didn't allow copying. Select the text and copy it yourself.";
  }
}

async function open(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    source.value = await file.text();
  } catch {
    message.value = 'The file could not be read.';
  }
}
</script>

<template>
  <div class="tool tool-single csv-script">
    <div class="tool-bar">
      <label for="script-json" class="tool-label">A few records of your JSON</label>
      <div class="tool-actions">
        <label class="btn btn-ghost">Open file<input type="file" accept=".json,.jsonl,.ndjson,.txt,application/json" class="visually-hidden" @change="open" /></label>
        <button type="button" class="btn btn-ghost" @click="source = ''">Clear</button>
      </div>
    </div>
    <textarea id="script-json" v-model="source" spellcheck="false" autocomplete="off"></textarea>
    <div class="tool-options">
      <label class="tool-select">Language
        <select v-model="language"><option v-for="(item, key) in LANGUAGES" :key="key" :value="key">{{ item.label }}</option></select>
      </label>
      <label class="tool-select">Separator
        <select v-model="delimiter"><option value=",">Comma</option><option value=";">Semicolon</option><option value="&#9;">Tab</option></select>
      </label>
      <label class="tool-check"><input v-model="mark" type="checkbox" /> Excel will open the file</label>
    </div>
    <p v-if="found.error" class="tool-status is-error" role="status">{{ found.error }}</p>
    <template v-else>
      <p class="tool-status" role="status">{{ table.cells.length }} {{ table.cells.length === 1 ? 'row' : 'rows' }}, {{ table.columns.length }} columns: {{ where }}.</p>
      <div class="table-wrap preview" tabindex="0" role="region" aria-label="Preview of the CSV">
        <table>
          <thead><tr><th v-for="name in table.columns" :key="name" scope="col">{{ name }}</th></tr></thead>
          <tbody><tr v-for="(row, i) in table.cells.slice(0, ROWS)" :key="i"><td v-for="(value, j) in row" :key="j">{{ value }}</td></tr></tbody>
        </table>
      </div>
      <pre tabindex="0"><code>{{ code }}</code></pre>
      <div class="tool-actions">
        <button type="button" class="btn btn-primary" @click="copy">{{ copied ? 'Copied' : 'Copy script' }}</button>
      </div>
      <p class="tool-hint">
        Your file has to be called <code>data.json</code>.
        <template v-if="LANGUAGES[language].file">Save the script beside it as <code>{{ LANGUAGES[language].file }}</code> and run <code>{{ LANGUAGES[language].run }}</code>.</template>
        <template v-else>Run the command in the same folder.</template>
        <template v-if="isNested(found.rows)"> Nested objects become columns with a dot in the name.</template>
      </p>
    </template>
    <p v-if="message" class="tool-status is-error" role="status">{{ message }}</p>
  </div>
</template>
