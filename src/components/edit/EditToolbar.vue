<script setup lang="ts">
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import ColorPicker from '@/components/ColorPicker.vue'
import { useStudioStore } from '@/stores/studio'
import type { EditorTool } from '@/types/editor'

withDefaults(defineProps<{ showProps?: boolean }>(), { showProps: true })

const store = useStudioStore()
const {
  tool,
  strokeWidth,
  cornerRadius,
  radiusEditable,
  radiusLimit,
  color,
  canUndo,
  canRedo,
  selected,
  elements,
  showGrid,
  snap,
} = storeToRefs(store)

const TOOLS: { id: EditorTool; label: string; icon: string; key: string }[] = [
  { id: 'select', label: 'Select', icon: 'MousePointer2', key: 'V' },
  { id: 'pen', label: 'Pen', icon: 'PenTool', key: 'P' },
  { id: 'line', label: 'Line', icon: 'Minus', key: 'L' },
  { id: 'rect', label: 'Rectangle', icon: 'Square', key: 'R' },
  { id: 'circle', label: 'Ellipse', icon: 'Circle', key: 'C' },
]

const colorOpen = ref(false)
const colorAnchor = ref<HTMLElement | null>(null)

const setTool = (next: EditorTool): void => {
  store.penCancel()
  store.setTool(next)
}

const openColor = (event: MouseEvent): void => {
  colorAnchor.value = event.currentTarget as HTMLElement
  colorOpen.value = true
}

const onRadius = (event: Event): void => {
  store.setCornerRadius(Number((event.target as HTMLInputElement).value))
}

const display = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '')
</script>

<template>
  <div class="studio-toolbar">
    <div class="toolbar-row toolbar-tools">
      <div class="tool-cluster" role="toolbar" aria-label="Tools">
        <button
          v-for="entry in TOOLS"
          :key="entry.id"
          type="button"
          class="tool-button"
          :class="{ 'is-active': tool === entry.id }"
          :title="`${entry.label} (${entry.key})`"
          :aria-pressed="tool === entry.id"
          @click="setTool(entry.id)"
        >
          <UiIcon :name="entry.icon" :size="16" :stroke-width="1.9" />
        </button>
      </div>

      <span class="divider" aria-hidden="true" />

      <div class="tool-cluster" aria-label="Edit">
        <button
          type="button"
          class="tool-button"
          title="Undo (⌘Z)"
          :disabled="!canUndo"
          @click="store.undo()"
        >
          <UiIcon name="Undo2" :size="15" :stroke-width="1.9" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Redo (⇧⌘Z)"
          :disabled="!canRedo"
          @click="store.redo()"
        >
          <UiIcon name="Redo2" :size="15" :stroke-width="1.9" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Duplicate (⌘D)"
          :disabled="!selected"
          @click="store.duplicateSelected()"
        >
          <UiIcon name="CopyPlus" :size="15" :stroke-width="1.9" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Delete"
          :disabled="!selected"
          @click="store.removeSelected()"
        >
          <UiIcon name="Trash2" :size="15" :stroke-width="1.9" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Clear canvas"
          :disabled="!elements.length"
          @click="store.clearAll()"
        >
          <UiIcon name="Eraser" :size="15" :stroke-width="1.9" />
        </button>
      </div>

      <span class="spacer" />

      <div class="tool-cluster" aria-label="Canvas view">
        <button
          type="button"
          class="tool-button"
          :class="{ 'is-active': showGrid }"
          title="Toggle grid"
          :aria-pressed="showGrid"
          @click="showGrid = !showGrid"
        >
          <UiIcon name="Grid3x3" :size="15" :stroke-width="1.9" />
        </button>
        <button
          type="button"
          class="tool-button"
          :class="{ 'is-active': snap }"
          title="Snap to 0.5"
          :aria-pressed="snap"
          @click="snap = !snap"
        >
          <UiIcon name="Magnet" :size="15" :stroke-width="1.9" />
        </button>
      </div>
    </div>

    <div v-if="showProps" class="toolbar-row toolbar-props">
      <label class="range-field">
        <span class="range-label">Stroke</span>
        <input
          v-model.number="strokeWidth"
          class="range"
          type="range"
          min="0.5"
          max="4"
          step="0.25"
          aria-label="Stroke width"
        />
        <span class="range-value">{{ display(strokeWidth) }}px</span>
      </label>

      <label
        class="range-field"
        :class="{ 'is-disabled': !radiusEditable }"
        :title="radiusEditable ? 'Corner radius' : 'Select a rectangle to round its corners'"
      >
        <span class="range-label">Radius</span>
        <input
          class="range"
          type="range"
          min="0"
          :max="radiusLimit"
          step="0.5"
          :disabled="!radiusEditable"
          :value="cornerRadius"
          aria-label="Corner radius"
          @input="onRadius"
        />
        <span class="range-value">{{ display(cornerRadius) }}</span>
      </label>

      <div class="color-field">
        <button
          type="button"
          class="color-swatch"
          :style="{ background: color }"
          title="Stroke colour"
          aria-label="Stroke colour"
          @click="openColor"
        />
        <span class="color-hex">{{ color.toUpperCase() }}</span>
        <ColorPicker
          v-if="colorOpen"
          v-model="color"
          :anchor="colorAnchor"
          @close="colorOpen = false"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.studio-toolbar {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.toolbar-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.toolbar-props {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  gap: 20px;
}

.tool-cluster {
  display: flex;
  align-items: center;
  gap: 2px;
}

.tool-button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    background 120ms ease,
    color 120ms ease,
    border-color 120ms ease;
}

.tool-button:hover:not(:disabled) {
  background: var(--hover-fill);
  color: var(--ink);
}

.tool-button.is-active {
  border-color: var(--line-strong);
  background: var(--hover-fill);
  color: var(--ink);
}

.tool-button:disabled {
  cursor: default;
  opacity: 0.3;
}

.divider {
  width: 1px;
  height: 20px;
  margin: 0 4px;
  background: var(--line);
}

.spacer {
  flex: 1;
}

.range-field {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 190px;
}

.range-field.is-disabled {
  opacity: 0.4;
}

.range-label {
  color: var(--muted);
  font-size: var(--text-small);
  font-weight: 450;
  white-space: nowrap;
}

.range-value {
  width: 38px;
  color: var(--ink);
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.range {
  width: 104px;
  height: 16px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.range::-webkit-slider-runnable-track {
  height: 2px;
  background: var(--line-strong);
}

.range::-webkit-slider-thumb {
  width: 12px;
  height: 12px;
  margin-top: -5px;
  appearance: none;
  border: 1.5px solid var(--ink);
  border-radius: 50%;
  background: var(--paper-card);
}

.range::-moz-range-track {
  height: 2px;
  background: var(--line-strong);
}

.range::-moz-range-thumb {
  width: 10px;
  height: 10px;
  border: 1.5px solid var(--ink);
  border-radius: 50%;
  background: var(--paper-card);
}

.range:disabled {
  cursor: default;
}

.range:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 2px;
}

.color-field {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.color-swatch {
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: 50%;
  cursor: pointer;
}

.color-hex {
  width: 62px;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}
</style>
