<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import EditorCanvas from '@/components/editor/EditorCanvas.vue'
import EditorChecks from '@/components/editor/EditorChecks.vue'
import EditorLayers from '@/components/editor/EditorLayers.vue'
import EditorOutput from '@/components/editor/EditorOutput.vue'
import EditorToolbar from '@/components/editor/EditorToolbar.vue'
import { useEditorStore } from '@/stores/editor'
import { useSettingsStore } from '@/stores/settings'
import type { EditorTool } from '@/types/editor'

const editor = useEditorStore()
const settings = useSettingsStore()

// The editor draws with the same colour the library is showing.
watch(
  () => settings.color,
  (color) => {
    editor.color = color
  },
  { immediate: true },
)

const SHORTCUTS: Record<string, EditorTool> = {
  v: 'select',
  p: 'pen',
  l: 'line',
  r: 'rect',
  c: 'circle',
}

const onKeyDown = (event: KeyboardEvent): void => {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target as HTMLElement | null
  if (target?.matches('input, textarea, select, [contenteditable="true"]')) return
  const next = SHORTCUTS[event.key.toLowerCase()]
  if (!next) return
  editor.penCancel()
  editor.setTool(next)
}

onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))
</script>

<template>
  <section class="guide">
    <header class="guide-head">
      <h1 class="guide-title">SVG editor</h1>
      <p class="guide-copy">
        Draw on the lucide grid — 24 × 24, 1px of padding, 2px stroke, round
        caps — and copy the markup straight out.
      </p>
    </header>

    <div class="editor-shell">
      <aside class="column column-left">
        <EditorToolbar />
        <EditorLayers />
      </aside>

      <div class="column column-center">
        <div class="canvas-frame">
          <EditorCanvas />
        </div>
        <p class="canvas-hint">
          Drag a point to move it · double-click a segment to add one · arrow
          keys nudge by 0.5
        </p>
      </div>

      <aside class="column column-right">
        <EditorOutput />
        <EditorChecks />
      </aside>
    </div>
  </section>
</template>

<style scoped>
.guide {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 32px 0 64px;
}

.guide-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.guide-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 32px;
  font-style: italic;
  font-weight: 400;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--ink);
}

.guide-copy {
  margin: 0;
  max-width: 560px;
  font-family: var(--font-ui);
  font-size: var(--text-body);
  line-height: 20px;
  color: var(--muted);
}

.editor-shell {
  display: grid;
  grid-template-columns: 224px minmax(0, 1fr) 300px;
  gap: var(--workspace-gap);
  align-items: start;
}

.column {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.column-left {
  min-height: 0;
}

.column-center {
  align-items: center;
}

.canvas-frame {
  width: 100%;
  max-width: 520px;
}

.canvas-hint {
  margin: 0;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 16px;
  color: var(--muted);
  text-align: center;
}

@media (max-width: 1180px) {
  .editor-shell {
    grid-template-columns: 208px minmax(0, 1fr);
  }

  .column-right {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: start;
  }
}

@media (max-width: 900px) {
  .editor-shell {
    grid-template-columns: minmax(0, 1fr);
  }

  .column-right {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
