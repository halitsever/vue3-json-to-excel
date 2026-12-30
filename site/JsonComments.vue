<script setup>
import { computed, ref } from 'vue';
import { clean } from './json-comments.mjs';

const SAMPLE = `{
  // change for production
  "port": 8080,
  "docs": "https://example.com", /* the // in a link stays */
  "tags": ["web", "api",], # trailing comma
}`;

const source = ref(SAMPLE);
const hash = ref(true);
const commas = ref(true);
const small = ref(false);
const copied = ref(false);
const failed = ref(false);

const result = computed(() => clean(source.value, { hash: hash.value, commas: commas.value }));
const output = computed(() => {
  if (!source.value.trim() || !result.value.ok) return '';
  return small.value ? JSON.stringify(JSON.parse(result.value.text.replace(/^\uFEFF/, ''))) : result.value.text;
});
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const summary = computed(() => {
  const { comments, removedCommas } = result.value;
  if (!comments.length && !removedCommas.length) return 'No comments found. This is valid JSON.';
  const parts = [comments.length && count(comments.length, 'comment'), removedCommas.length && count(removedCommas.length, 'trailing comma')].filter(Boolean);
  return `Removed ${parts.join(' and ')}. The result is valid JSON.`;
});

async function copy() {
  try {
    await navigator.clipboard.writeText(output.value);
    copied.value = true;
    failed.value = false;
    setTimeout(() => (copied.value = false), 1500);
  } catch {
    failed.value = true;
  }
}
</script>

<template>
  <div class="tool tool-single">
    <div class="tool-pair">
      <div>
        <div class="tool-bar">
          <label for="jc-input" class="tool-label">JSON with comments</label>
          <div class="tool-actions"><button type="button" class="btn btn-ghost" @click="source = ''">Clear</button></div>
        </div>
        <textarea id="jc-input" v-model="source" spellcheck="false" autocomplete="off" placeholder='{ "a": 1 } // note'></textarea>
      </div>
      <div>
        <div class="tool-bar">
          <span class="tool-label">Valid JSON</span>
          <div class="tool-actions">
            <button type="button" class="btn btn-primary" :class="{ 'is-disabled': !output }" :disabled="!output" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
          </div>
        </div>
        <textarea readonly spellcheck="false" aria-label="JSON without comments" :value="output"></textarea>
      </div>
    </div>
    <template v-if="source.trim()">
      <p v-if="result.ok" class="tool-hint" role="status">{{ summary }}</p>
      <p v-else class="tool-status is-error" role="status">
        Still not valid: {{ result.error }}<template v-if="result.json5"> Single quotes or names without quotes belong to JSON5, not JSON.</template>
      </p>
    </template>
    <div class="tool-options">
      <label class="tool-check"><input v-model="commas" type="checkbox" /><span>Remove trailing commas</span></label>
      <label class="tool-check"><input v-model="hash" type="checkbox" /><span>Treat # as a comment</span></label>
      <label class="tool-check"><input v-model="small" type="checkbox" /><span>One line</span></label>
    </div>
    <p v-if="failed" class="tool-status is-error" role="status">The browser didn't allow copying. Select the text and copy it yourself.</p>
  </div>
</template>
