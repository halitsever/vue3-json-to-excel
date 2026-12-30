<script setup>
import { computed, ref } from 'vue';
import { EXCELS } from './excel-steps.mjs';

const id = ref(EXCELS[0].id);
const excel = computed(() => EXCELS.find((e) => e.id === id.value));
</script>

<template>
  <div class="tool tool-single">
    <label for="excel-version" class="tool-label">Which Excel do you have?</label>
    <select id="excel-version" v-model="id" class="excel-select">
      <option v-for="e in EXCELS" :key="e.id" :value="e.id">{{ e.label }}</option>
    </select>
    <div class="excel-answer" role="status">
      <p><strong>{{ excel.title }}</strong></p>
      <ol>
        <li v-for="step in excel.steps" :key="step">{{ step }}</li>
      </ol>
      <p v-if="excel.note">{{ excel.note }}</p>
      <p v-if="excel.convert"><a class="btn btn-primary" href="/vue3-json-to-excel/">Open the converter</a></p>
    </div>
  </div>
</template>
