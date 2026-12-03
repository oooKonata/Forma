<script setup lang="ts">
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import { useEditorStore } from '@/stores/editor'
import type { EditorTool } from '@/types/editor'

const store = useEditorStore()
const {
  tool,
  canUndo,
  canRedo,
  selected,
  elements,
  showGrid,
  showKeylines,
  snap,
  strokeWidth,
} = storeToRefs(store)

const TOOLS: { id: EditorTool; label: string; icon: string; key: string }[] = [
  { id: 'select', label: 'Select', icon: 'MousePointer2', key: 'V' },
  { id: 'pen', label: 'Pen', icon: 'PenTool', key: 'P' },
  { id: 'line', label: 'Line', icon: 'Minus', key: 'L' },
  { id: 'rect', label: 'Rectangle', icon: 'Square', key: 'R' },
  { id: 'circle', label: 'Circle', icon: 'Circle', key: 'C' },
]

const STROKES = [1, 1.5, 2, 2.5, 3]

const setTool = (next: EditorTool): void => {
  store.penCancel()
  store.setTool(next)
}
</script>

<template>
  <div class="panel">
    <div class="tools">
      <button
        v-for="entry in TOOLS"
        :key="entry.id"
        type="button"
        class="tool"
        :class="{ 'is-active': tool === entry.id }"
        :title="`${entry.label} (${entry.key})`"
        :aria-pressed="tool === entry.id"
        @click="setTool(entry.id)"
      >
        <UiIcon :name="entry.icon" :size="16" />
        <span class="tool-key">{{ entry.key }}</span>
      </button>
    </div>

    <div class="actions">
      <button
        type="button"
        class="action"
        title="Undo (Ctrl Z)"
        :disabled="!canUndo"
        @click="store.undo()"
      >
        <UiIcon name="Undo2" :size="15" />
      </button>
      <button
        type="button"
        class="action"
        title="Redo (Ctrl Shift Z)"
        :disabled="!canRedo"
        @click="store.redo()"
      >
        <UiIcon name="Redo2" :size="15" />
      </button>
      <button
        type="button"
        class="action"
        title="Duplicate"
        :disabled="!selected"
        @click="store.duplicateSelected()"
      >
        <UiIcon name="CopyPlus" :size="15" />
      </button>
      <button
        type="button"
        class="action"
        title="Delete"
        :disabled="!selected"
        @click="store.removeSelected()"
      >
        <UiIcon name="Trash2" :size="15" />
      </button>
      <button
        type="button"
        class="action"
        title="Clear canvas"
        :disabled="!elements.length"
        @click="store.clearAll()"
      >
        <UiIcon name="Eraser" :size="15" />
      </button>
    </div>

    <div class="stroke">
      <span class="field-label">Stroke</span>
      <div class="stroke-options">
        <button
          v-for="width in STROKES"
          :key="width"
          type="button"
          class="stroke-option"
          :class="{ 'is-active': strokeWidth === width }"
          @click="strokeWidth = width"
        >
          {{ width }}
        </button>
      </div>
    </div>

    <div class="toggles">
      <label class="toggle">
        <input v-model="showGrid" type="checkbox" />
        <span>Grid</span>
      </label>
      <label class="toggle">
        <input v-model="showKeylines" type="checkbox" />
        <span>Keylines</span>
      </label>
      <label class="toggle">
        <input v-model="snap" type="checkbox" />
        <span>Snap 0.5</span>
      </label>
    </div>
  </div>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper);
}

.tools {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
}

.tool,
.action {
  display: grid;
  place-items: center;
  height: 32px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}

.tool {
  position: relative;
}

.tool-key {
  position: absolute;
  right: 3px;
  bottom: 1px;
  font-family: var(--font-ui);
  font-size: 8px;
  line-height: 1;
  color: var(--muted);
  opacity: 0.55;
}

.tool:hover,
.action:hover:not(:disabled) {
  background: var(--hover-fill);
  color: var(--ink);
}

.tool.is-active {
  border-color: var(--line-strong);
  background: var(--hover-fill);
  color: var(--ink);
}

.actions {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
}

.action:disabled {
  opacity: 0.32;
  cursor: default;
}

.stroke {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-label {
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 450;
  letter-spacing: 0.005em;
  line-height: 20px;
  color: var(--ink);
}

.stroke-options {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
}

.stroke-option {
  height: 28px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.stroke-option.is-active {
  border-color: var(--line-strong);
  color: var(--ink);
  background: var(--hover-fill);
}

.toggles {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 20px;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  color: var(--muted);
  cursor: pointer;
}

.toggle input {
  accent-color: var(--ink);
  margin: 0;
}
</style>
