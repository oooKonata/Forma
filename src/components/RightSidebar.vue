<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import IconPreviewPanel from '@/components/IconPreviewPanel.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useImportStore } from '@/stores/import'
import { importSvg } from '@/utils/svg-import'

const router = useRouter()
const importer = useImportStore()
const viewport = ref<HTMLElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const message = ref<string | null>(null)

/** Pick a file, then hand it to the review page — nothing is saved here. */
const openUpload = () => {
  message.value = null
  fileInput.value?.click()
}

const onFile = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  const text = await file.text()
  const result = importSvg(text, { fileName: file.name })
  if (!result.ok) {
    message.value = result.error
    return
  }

  importer.loadFromText(text, file.name)
  message.value = null
  void router.push({ name: 'import' })
}
</script>

<template>
  <aside class="right-sidebar" aria-label="Selected icon preview">
    <div ref="viewport" class="right-sidebar__scroll scroll-viewport">
      <IconPreviewPanel />
    </div>
    <OverlayScrollbar :target="viewport" />

    <div class="right-sidebar__footer">
      <button type="button" class="upload-button" @click="openUpload">
        <UiIcon name="Upload" :size="16" :stroke-width="2" />
        <span>Upload icon</span>
      </button>
      <p v-if="message" class="upload-error">{{ message }}</p>
      <input
        ref="fileInput"
        class="sr-only"
        type="file"
        accept="image/svg+xml,.svg"
        tabindex="-1"
        @change="onFile"
      />
    </div>
  </aside>
</template>

<style scoped>
/* Mirrors .left-sidebar: a pinned frame whose inner viewport carries the
   overlay thumb. Nothing here scrolls unless the column runs out of room. */
.right-sidebar {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.right-sidebar__scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 24px var(--workspace-padding) 0 var(--workspace-padding);
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* The upload entry lives outside the scroller so it stays glued to the bottom
   of the column: 24px of air on every side of the button. */
.right-sidebar__footer {
  flex: 0 0 auto;
  padding: 24px var(--workspace-padding);
}

.upload-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  height: 36px;
  padding: 0 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 120ms ease,
    border-color 120ms ease,
    color 120ms ease;
}

.upload-button:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.upload-error {
  margin: 8px 0 0;
  color: var(--accent);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 1.4;
}
</style>
