<script setup>
import { computed, ref } from 'vue';
import { BLOCK_LIMIT, toBlock, toSlack } from './slack.mjs';

const SAMPLE = `## Release 2.4

The new **search** is live. Read the [notes](https://example.com/notes).

* Results load *twice* as fast
* ~~Old filter page~~ removed

| Team | Tests | Status |
| :--- | ----: | :----- |
| Web | 214 | **passed** |
| API | 98 | 2 failed |`;
const TARGETS = [
  { value: 'message', label: 'A message I send', hint: 'Paste it into the message field, then press Command Shift F on a Mac or Ctrl Shift F on Windows and Linux to apply the formatting.' },
  { value: 'app', label: 'A bot, mrkdwn text', hint: 'For the text field of chat.postMessage or a webhook, and for text objects of the type mrkdwn.' },
  { value: 'block', label: 'A bot, markdown block', hint: 'The whole payload. Slack reads the Markdown itself and draws real tables.' },
];

const source = ref(SAMPLE);
const target = ref('message');
const copied = ref(false);
const failed = ref(false);

const result = computed(() => {
  if (!source.value.trim()) return '';
  return target.value === 'block' ? toBlock(source.value) : toSlack(source.value, target.value === 'app');
});
const hint = computed(() => TARGETS.find((t) => t.value === target.value).hint);
const tooLong = computed(() => target.value === 'block' && source.value.trim().length > BLOCK_LIMIT);

async function copy() {
  try {
    await navigator.clipboard.writeText(result.value);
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
    <fieldset class="tool-targets">
      <legend class="tool-label">Where does it go?</legend>
      <label v-for="t in TARGETS" :key="t.value" class="tool-check"><input v-model="target" type="radio" name="target" :value="t.value" /><span>{{ t.label }}</span></label>
    </fieldset>
    <div class="tool-pair">
      <div>
        <div class="tool-bar">
          <label for="md-input" class="tool-label">Markdown</label>
          <div class="tool-actions"><button type="button" class="btn btn-ghost" @click="source = ''">Clear</button></div>
        </div>
        <textarea id="md-input" v-model="source" spellcheck="false" autocomplete="off" placeholder="**bold**"></textarea>
      </div>
      <div>
        <div class="tool-bar">
          <span class="tool-label">For Slack</span>
          <div class="tool-actions">
            <button type="button" class="btn btn-primary" :class="{ 'is-disabled': !result }" :disabled="!result" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
          </div>
        </div>
        <textarea readonly spellcheck="false" aria-label="Text for Slack" :value="result"></textarea>
      </div>
    </div>
    <p class="tool-hint" aria-live="polite">{{ hint }}</p>
    <p v-if="tooLong" class="tool-status is-error" role="status">This is {{ source.trim().length.toLocaleString('en-US') }} characters. Slack takes 12,000 in the markdown blocks of one message, so split it.</p>
    <p v-if="failed" class="tool-status is-error" role="status">The browser didn't allow copying. Select the text and copy it yourself.</p>
  </div>
</template>
