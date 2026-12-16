<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import ColorPicker from '@/components/ColorPicker.vue'
import { useEditStore } from '@/stores/edit'
import type { EditorTool } from '@/types/editor'

withDefaults(defineProps<{ showProps?: boolean }>(), { showProps: true })

const store = useEditStore()
const {
  tool,
  strokeWidth,
  cornerRadius,
  radiusEditable,
  radiusLimit,
  strokeColor,
  canUndo,
  canRedo,
  selected,
  selectedIds,
  elements,
  showGrid,
  showGuides,
  snap,
  vectorEditing,
} = storeToRefs(store)

const TOOLS: { id: EditorTool; label: string; icon: string; key: string }[] = [
  { id: 'select', label: 'Select', icon: 'MousePointer2', key: 'V' },
  { id: 'pen', label: 'Pen', icon: 'PenTool', key: 'P' },
  { id: 'line', label: 'Line', icon: 'Minus', key: 'L' },
  { id: 'rect', label: 'Rectangle', icon: 'Square', key: 'R' },
  { id: 'circle', label: 'Ellipse', icon: 'Circle', key: 'C' },
]

/** Toolbar entries shown while point editing replaces the regular tools. */
const EDIT_TOOLS = [
  { key: 'move', label: 'Move', icon: 'Move' },
  { key: 'lasso', label: 'Lasso', icon: 'Lasso' },
  { key: 'paint', label: 'Paint', icon: 'Paintbrush' },
  { key: 'bend', label: 'Bend', icon: 'Spline' },
  { key: 'cut', label: 'Cut', icon: 'Scissors' },
  { key: 'erase', label: 'Erase', icon: 'Eraser' },
] as const

type EditToolKey = (typeof EDIT_TOOLS)[number]['key']

/**
 * A pointer-pressed toolbar button keeps focus, and the canvas only handles
 * shortcuts while it owns the keyboard - so clicking Rotate would silently
 * disable Cmd+Z, Delete and the tool keys until the artboard was clicked again.
 * Pointer activation hands the keyboard straight back; keyboard activation
 * (Enter/Space on a focused button) keeps its focus for assistive tech.
 */
const returnKeyboardToCanvas = (event: Event): void => {
  const button = (event.target as HTMLElement | null)?.closest('button')
  if (button && !(button as HTMLButtonElement).disabled) button.blur()
}

/** Only Move ships; the other point tools are visible placeholders. */
const chooseEditTool = (key: EditToolKey): void => {
  if (key === 'move') store.selectAnchor(null)
}

/** The point tools beyond Move are placeholders; the canvas only ships Move. */
const isPlannedTool = (key: EditToolKey): boolean => key !== 'move'

/** Object transforms and layer order: counts drive the disabled states. */
const selectionCount = computed(() => selectedIds.value.length)
const canTransform = computed(() => selectionCount.value > 0)
const canAlign = computed(() => selectionCount.value >= 2)
const canDistribute = computed(() => selectionCount.value >= 3)

const rotate = (degrees: number): void => store.rotateSelection(degrees)
const flip = (axis: 'horizontal' | 'vertical'): void => store.flipSelection(axis)

const align = (
  mode: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom',
): void => store.alignSelection(mode)

const distribute = (axis: 'x' | 'y'): void =>
  store.distributeSelection(axis)

const ALIGN_ACTIONS = [
  { mode: 'left', label: 'Align left', icon: 'AlignStartVertical' },
  { mode: 'center-x', label: 'Align horizontal centers', icon: 'AlignCenterVertical' },
  { mode: 'right', label: 'Align right', icon: 'AlignEndVertical' },
  { mode: 'top', label: 'Align top', icon: 'AlignStartHorizontal' },
  { mode: 'center-y', label: 'Align vertical centers', icon: 'AlignCenterHorizontal' },
  { mode: 'bottom', label: 'Align bottom', icon: 'AlignEndHorizontal' },
] as const

const DISTRIBUTE_ACTIONS = [
  { axis: 'x', label: 'Distribute horizontally', icon: 'BetweenVerticalStart' },
  { axis: 'y', label: 'Distribute vertically', icon: 'BetweenHorizontalStart' },
] as const

/** Point editing only applies to paths and lines. */
const canEditVector = computed(() => Boolean(selected.value))

const editModeTitle = computed(() =>
  canEditVector.value ? 'Edit mode' : 'Select an object to edit its points',
)

const enterVectorEdit = (): void => {
  const element = selected.value
  if (!element) return
  store.penCancel()
  store.enterVectorEdit(element.id)
}

/** One slot, two actions: open point editing or leave it. */
const modeToggleTitle = computed(() =>
  vectorEditing.value ? 'Exit edit mode' : editModeTitle.value,
)

const toggleMode = (): void => {
  if (vectorEditing.value) store.exitVectorEdit()
  else enterVectorEdit()
}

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
  <div class="edit-toolbar" @pointerup="returnKeyboardToCanvas">
    <div
      class="toolbar-row toolbar-tools"
      :class="{ 'toolbar-vector': vectorEditing }"
    >
      <template v-if="!vectorEditing">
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
            <UiIcon :name="entry.icon" :size="16" :stroke-width="2" />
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
            <UiIcon name="Undo2" :size="16" :stroke-width="2" />
          </button>
          <button
            type="button"
            class="tool-button"
            title="Redo (⇧⌘Z)"
            :disabled="!canRedo"
            @click="store.redo()"
          >
            <UiIcon name="Redo2" :size="16" :stroke-width="2" />
          </button>
          <button
            type="button"
            class="tool-button"
            title="Duplicate (⌘D)"
            :disabled="!selected"
            @click="store.duplicateSelected()"
          >
            <UiIcon name="CopyPlus" :size="16" :stroke-width="2" />
          </button>
          <button
            type="button"
            class="tool-button"
            title="Delete"
            :disabled="!selected"
            @click="store.removeSelected()"
          >
            <UiIcon name="Trash2" :size="16" :stroke-width="2" />
          </button>
          <button
            type="button"
            class="tool-button"
            title="Clear canvas"
            :disabled="!elements.length"
            @click="store.clearAll()"
          >
            <UiIcon name="Eraser" :size="16" :stroke-width="2" />
          </button>
        </div>
      </template>

      <template v-else>
        <div class="tool-cluster" role="toolbar" aria-label="Point editing">
          <button
            v-for="entry in EDIT_TOOLS"
            :key="entry.key"
            type="button"
            class="edit-tool"
            :class="{ 'is-active': entry.key === 'move' }"
            :aria-label="entry.label"
            :aria-pressed="entry.key === 'move'"
            :aria-disabled="isPlannedTool(entry.key)"
            :disabled="isPlannedTool(entry.key)"
            :title="isPlannedTool(entry.key) ? '开发中 · Coming soon' : entry.label"
            @click="chooseEditTool(entry.key)"
          >
            <UiIcon :name="entry.icon" :size="16" :stroke-width="2" />
            <span>{{ entry.label }}</span>
          </button>
        </div>

        <span class="divider" aria-hidden="true" />

        <button
          type="button"
          class="edit-tool"
          disabled
          aria-disabled="true"
          aria-label="More"
          title="开发中 · Coming soon"
        >
          <span>More</span>
          <UiIcon name="ChevronDown" :size="16" :stroke-width="2" />
        </button>
      </template>

      <span class="spacer" />

      <!-- Mode switch stays in place; only the glyph and action swap. -->
      <button
        type="button"
        class="tool-button"
        :title="modeToggleTitle"
        :aria-label="modeToggleTitle"
        :disabled="!vectorEditing && !canEditVector"
        @click="toggleMode"
      >
        <UiIcon
          :name="vectorEditing ? 'X' : 'VectorSquare'"
          :size="16"
          :stroke-width="2"
        />
      </button>

      <span class="divider" aria-hidden="true" />

      <div class="tool-cluster" aria-label="Canvas view">
        <button
          type="button"
          class="tool-button"
          :class="{ 'is-active': showGuides }"
          title="Toggle reference guides"
          :aria-pressed="showGuides"
          @click="showGuides = !showGuides"
        >
          <UiIcon name="CircleDashed" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          :class="{ 'is-active': showGrid }"
          title="Toggle grid"
          :aria-pressed="showGrid"
          @click="showGrid = !showGrid"
        >
          <UiIcon name="Grid2X2" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          :class="{ 'is-active': snap }"
          title="Snap to 0.5"
          :aria-pressed="snap"
          @click="snap = !snap"
        >
          <UiIcon name="Magnet" :size="16" :stroke-width="2" />
        </button>
      </div>
    </div>

    <div
      v-if="!vectorEditing"
      class="toolbar-row toolbar-edit"
      role="toolbar"
      aria-label="Transform"
    >
      <div class="tool-cluster">
        <button
          type="button"
          class="tool-button"
          title="Rotate left 90°"
          aria-label="Rotate left 90 degrees"
          :disabled="!canTransform"
          @click="rotate(-90)"
        >
          <UiIcon name="RotateCcw" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Rotate right 90°"
          aria-label="Rotate right 90 degrees"
          :disabled="!canTransform"
          @click="rotate(90)"
        >
          <UiIcon name="RotateCw" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Flip horizontal"
          aria-label="Flip horizontal"
          :disabled="!canTransform"
          @click="flip('horizontal')"
        >
          <UiIcon name="FlipHorizontal" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Flip vertical"
          aria-label="Flip vertical"
          :disabled="!canTransform"
          @click="flip('vertical')"
        >
          <UiIcon name="FlipVertical" :size="16" :stroke-width="2" />
        </button>
      </div>

      <span class="divider" aria-hidden="true" />

      <div class="tool-cluster" role="group" aria-label="Align">
        <button
          v-for="action in ALIGN_ACTIONS"
          :key="action.mode"
          type="button"
          class="tool-button"
          :title="action.label"
          :aria-label="action.label"
          :disabled="!canAlign"
          @click="align(action.mode)"
        >
          <UiIcon :name="action.icon" :size="16" :stroke-width="2" />
        </button>
      </div>

      <span class="divider" aria-hidden="true" />

      <div class="tool-cluster" role="group" aria-label="Distribute and layer">
        <button
          v-for="action in DISTRIBUTE_ACTIONS"
          :key="action.axis"
          type="button"
          class="tool-button"
          :title="action.label"
          :aria-label="action.label"
          :disabled="!canDistribute"
          @click="distribute(action.axis)"
        >
          <UiIcon :name="action.icon" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Bring forward"
          aria-label="Bring forward"
          :disabled="!canTransform"
          @click="store.raiseSelection()"
        >
          <UiIcon name="ArrowUp" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Send backward"
          aria-label="Send backward"
          :disabled="!canTransform"
          @click="store.lowerSelection()"
        >
          <UiIcon name="ArrowDown" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Bring to front"
          aria-label="Bring to front"
          :disabled="!canTransform"
          @click="store.bringSelectionToFront()"
        >
          <UiIcon name="BringToFront" :size="16" :stroke-width="2" />
        </button>
        <button
          type="button"
          class="tool-button"
          title="Send to back"
          aria-label="Send to back"
          :disabled="!canTransform"
          @click="store.sendSelectionToBack()"
        >
          <UiIcon name="SendToBack" :size="16" :stroke-width="2" />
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
          :style="{ background: strokeColor }"
          title="Stroke colour"
          aria-label="Stroke colour"
          @click="openColor"
        />
        <span class="color-hex">{{ strokeColor.toUpperCase() }}</span>
        <ColorPicker
          v-if="colorOpen"
          v-model="strokeColor"
          :anchor="colorAnchor"
          @close="colorOpen = false"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.edit-toolbar {
  width: 100%;
  padding: 11px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.toolbar-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.toolbar-edit {
  margin-top: 8px;
  flex-wrap: wrap;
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
  gap: 8px;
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
  color: var(--ink);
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

/* Point-editing tools keep their labels, but share the toolbar's 32px
   rhythm and the same active treatment as the regular icon buttons. */
.edit-tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 13px;
  line-height: 32px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 120ms ease,
    color 120ms ease,
    border-color 120ms ease;
}

.edit-tool:hover:not(:disabled) {
  background: var(--hover-fill);
  color: var(--ink);
}

.edit-tool.is-active {
  border-color: var(--line-strong);
  background: var(--hover-fill);
  color: var(--ink);
}

.edit-tool:disabled {
  cursor: default;
  opacity: 0.3;
}

.divider {
  width: 1px;
  height: 16px;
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
