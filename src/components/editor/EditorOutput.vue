<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import { useEditorStore } from '@/stores/editor'
import { writeClipboard } from '@/utils/clipboard'
import { downloadSvg } from '@/utils/download'

const store = useEditorStore()
const { svgCode, status, elements } = storeToRefs(store)

const importText = ref('')
const copied = ref(false)
const previewSize = ref(96)
const SIZES = [16, 24, 48, 96]

const byteCount = computed(() => new TextEncoder().encode(svgCode.value).length)

const copyCode = async (): Promise<void> => {
  try {
    await writeClipboard(svgCode.value)
    copied.value = true
    window.setTimeout(() => {
      copied.value = false
    }, 1400)
  } catch {
    copied.value = false
  }
}

const download = (): void => {
  downloadSvg('icon.svg', svgCode.value)
}

const importDocument = (): void => {
  if (!importText.value.trim()) return
  if (store.replaceDocument(importText.value)) importText.value = ''
}
</script>

<template>
  <div class="panel output">
    <div class="panel-head">
      <span>Preview</span>
      <span class="sizes">
        <button
          v-for="size in SIZES"
          :key="size"
          type="button"
          class="size"
          :class="{ 'is-active': previewSize === size }"
          @click="previewSize = size"
        >
          {{ size }}
        </button>
      </span>
    </div>

    <div class="preview-box">
      <!-- The markup is generated from the parsed element list, never raw author input. -->
      <div
        class="preview"
        :style="{ width: `${previewSize}px`, height: `${previewSize}px` }"
        v-html="svgCode"
      />
    </div>

    <div class="panel-head code-head">
      <span>SVG</span>
      <span class="bytes">{{ byteCount }} B</span>
    </div>

    <pre class="code"><code>{{ svgCode }}</code></pre>

    <div class="actions">
      <button type="button" class="action" :disabled="!elements.length" @click="copyCode">
        <UiIcon :name="copied ? 'Check' : 'Copy'" :size="15" />
        <span>{{ copied ? 'Copied' : 'Copy' }}</span>
      </button>
      <button type="button" class="action" :disabled="!elements.length" @click="download">
        <UiIcon name="Download" :size="15" />
        <span>Download</span>
      </button>
    </div>

    <details class="import">
      <summary>Import SVG</summary>
      <textarea
        v-model="importText"
        class="import-input"
        spellcheck="false"
        placeholder="<svg viewBox=&quot;0 0 24 24&quot;>…</svg>"
      />
      <button type="button" class="action import-action" @click="importDocument">
        <UiIcon name="Upload" :size="15" />
        <span>Replace canvas</span>
      </button>
      <p v-if="status" class="status">{{ status }}</p>
    </details>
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20px;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  line-height: 20px;
  color: var(--ink);
}

.sizes {
  display: flex;
  gap: 2px;
}

.size {
  height: 20px;
  padding: 0 5px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.size:hover {
  color: var(--ink);
}

.size.is-active {
  background: var(--hover-fill);
  color: var(--ink);
}

.preview-box {
  display: grid;
  place-items: center;
  min-height: 132px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background:
    linear-gradient(45deg, rgba(27, 26, 22, 0.04) 25%, transparent 25%) 0 0 / 12px 12px,
    linear-gradient(-45deg, rgba(27, 26, 22, 0.04) 25%, transparent 25%) 0 0 / 12px 12px,
    var(--cream);
}

.preview {
  flex: 0 0 auto;
}

.preview :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}

.code-head {
  margin-top: 4px;
}

.bytes {
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}

.code {
  margin: 0;
  padding: 8px;
  max-height: 132px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--cream);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  line-height: 16px;
  color: var(--ink);
  white-space: pre-wrap;
  word-break: break-all;
  scrollbar-width: thin;
}

.actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.action {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: transparent;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease;
}

.action:hover:not(:disabled) {
  border-color: var(--line-strong);
  background: var(--hover-fill);
}

.action:disabled {
  opacity: 0.4;
  cursor: default;
}

.import {
  margin-top: 4px;
}

.import summary {
  height: 20px;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 450;
  line-height: 20px;
  color: var(--muted);
  cursor: pointer;
}

.import-input {
  width: 100%;
  height: 72px;
  margin-top: 8px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--cream);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  line-height: 16px;
  color: var(--ink);
  resize: vertical;
}

.import-action {
  width: 100%;
  margin-top: 8px;
}

.status {
  margin: 4px 0 0;
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  line-height: 14px;
  color: var(--muted);
}
</style>
