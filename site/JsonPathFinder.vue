<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import { preview, search, toJavaScript, toJq, toJsonPath, toPostgres, toPython } from './json-path.mjs';

const SAMPLE = `{
  "shop": "Kiosk",
  "orders": [
    {
      "id": 1001,
      "customer": { "name": "Ada", "zip code": "02116" },
      "items": [
        { "sku": "LMP-1", "price": 39.9 },
        { "sku": "CBL-3", "price": 7.5 }
      ]
    },
    {
      "id": 1002,
      "customer": { "name": "Leo", "zip code": "10001" },
      "items": [{ "sku": "MON-7", "price": 189 }]
    }
  ]
}`;
const LIMIT = 300;

const source = shallowRef(SAMPLE);
const query = ref('');
const picked = shallowRef(['orders', 0, 'items', 1, 'sku']);
const copied = ref('');
const failed = ref(false);
const fileError = ref('');

const parsed = computed(() => {
  if (!source.value.trim()) return { error: 'Paste JSON or open a file.' };
  try {
    return { data: JSON.parse(source.value.replace(/^\uFEFF/, '')) };
  } catch (e) {
    return { error: `This is not valid JSON: ${e.message}` };
  }
});
const found = computed(() => (parsed.value.error ? { rows: [], total: 0 } : search(parsed.value.data, query.value, LIMIT)));

/** Follows the picked path in the current document. Null when the document changed and the path is gone. */
const value = computed(() => {
  if (parsed.value.error) return null;
  let node = parsed.value.data;
  for (const step of picked.value) {
    if (node === null || typeof node !== 'object' || !Object.hasOwn(node, step)) return null;
    node = node[step];
  }
  return { node };
});
const paths = computed(() => {
  if (!value.value) return [];
  const p = picked.value;
  const list = [
    ['JSONPath', toJsonPath(p)],
    ['JavaScript', toJavaScript(p)],
    ['JavaScript, if a part can be missing', toJavaScript(p, true)],
    ['Python', toPython(p)],
    ['jq', toJq(p)],
    ['PostgreSQL', toPostgres(p, value.value.node)],
  ];
  if (p.some((step) => typeof step === 'number')) list.push(['Every item, JSONPath', toJsonPath(p, true)], ['Every item, jq', toJq(p, true)]);
  return p.length ? list : list.filter(([name]) => !name.includes('missing') && name !== 'PostgreSQL');
});
const same = (a, b) => a.length === b.length && a.every((step, i) => step === b[i]);
const label = (path) => (path.length ? (typeof path[path.length - 1] === 'number' ? `[${path[path.length - 1]}]` : path[path.length - 1]) : 'everything');

watch([source, picked], () => (copied.value = ''));
watch(source, () => (fileError.value = ''));

async function copy(name, text) {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = name;
    failed.value = false;
  } catch {
    failed.value = true;
  }
}

async function open(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    source.value = await file.text();
    query.value = '';
    picked.value = [];
  } catch {
    fileError.value = 'The file could not be read.';
  }
}
</script>

<template>
  <div class="tool path-tool">
    <div>
      <div class="tool-bar">
        <label for="path-json" class="tool-label">JSON</label>
        <div class="tool-actions">
          <label class="btn btn-ghost">Open file<input type="file" accept=".json,.geojson,.txt,application/json" class="visually-hidden" @change="open" /></label>
          <button type="button" class="btn btn-ghost" @click="source = ''">Clear</button>
        </div>
      </div>
      <textarea id="path-json" v-model="source" spellcheck="false" autocomplete="off" placeholder='{ "user": { "name": "Ada" } }'></textarea>
    </div>
    <div>
      <div class="tool-bar path-search">
        <label for="path-query" class="tool-label">Find a key or value</label>
        <input id="path-query" v-model="query" type="search" placeholder="sku" spellcheck="false" autocapitalize="off" autocomplete="off" />
      </div>
      <p v-if="parsed.error || fileError" class="tool-status is-error" role="status">{{ fileError || parsed.error }}</p>
      <template v-else>
        <p v-if="!found.total" class="tool-status" role="status">Nothing found for "{{ query }}".</p>
        <ul v-else class="path-list" aria-label="Values in the JSON">
          <li v-for="row in found.rows" :key="row.path.join('\u0000') + row.path.length">
            <button type="button" :aria-pressed="same(row.path, picked)" :style="{ paddingLeft: `${10 + (query.trim() ? 0 : Math.min(row.path.length, 12) * 14)}px` }" @click="picked = row.path">
              <span class="path-key">{{ query.trim() ? toJsonPath(row.path) : label(row.path) }}</span>
              <span class="path-value">{{ preview(row.value) }}</span>
            </button>
          </li>
        </ul>
        <p class="tool-hint">
          {{ found.total }} {{ found.total === 1 ? 'value' : 'values' }}{{ query.trim() ? ' found' : '' }}<template v-if="found.total > LIMIT">. The first {{ LIMIT }} are shown, search for the rest</template>.
        </p>
      </template>
    </div>
    <div class="path-result" aria-live="polite">
      <p v-if="!parsed.error && !value" class="tool-status">Click a value to get its path.</p>
      <dl v-else-if="value">
        <div v-for="[name, text] in paths" :key="name">
          <dt>{{ name }}</dt>
          <dd><code>{{ text }}</code><button type="button" class="btn" :aria-label="`Copy ${name}`" @click="copy(name, text)">{{ copied === name ? 'Copied' : 'Copy' }}</button></dd>
        </div>
      </dl>
      <p v-if="failed" class="tool-status is-error" role="status">The browser didn't allow copying. Select the text and copy it yourself.</p>
    </div>
  </div>
</template>
