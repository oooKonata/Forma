<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const { issues } = storeToRefs(store)
</script>

<template>
  <div class="panel">
    <div class="panel-head">Design rules</div>
    <ul class="checks">
      <li
        v-for="issue in issues"
        :key="issue.label"
        class="check"
        :class="`is-${issue.level}`"
      >
        <span class="dot" aria-hidden="true" />
        <span class="text">
          <span class="label">{{ issue.label }}</span>
          <span class="detail">{{ issue.detail }}</span>
        </span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper);
}

.panel-head {
  height: 20px;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  line-height: 20px;
  color: var(--ink);
}

.checks {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.check {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.dot {
  width: 6px;
  height: 6px;
  margin-top: 6px;
  border-radius: 50%;
  flex: 0 0 auto;
  background: var(--muted);
  opacity: 0.5;
}

.check.is-warn .dot {
  background: var(--accent);
  opacity: 1;
}

.text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.label {
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  line-height: 16px;
  color: var(--ink);
}

.check.is-warn .label {
  color: var(--accent);
}

.detail {
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  line-height: 14px;
  color: var(--muted);
}
</style>
