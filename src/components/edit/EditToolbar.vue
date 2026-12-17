<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useEditStore } from '@/stores/edit'
import type { EditorTool } from '@/types/editor'

const store = useEditStore()
const {
  tool,
  canUndo,
  canRedo,
  selected,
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

const setTool = (next: EditorTool): void => {
  store.penCancel()
  store.setTool(next)
}

const clearConfirmOpen = ref(false)

const confirmClear = (): void => {
  store.clearAll()
  clearConfirmOpen.value = false
}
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
            @click="clearConfirmOpen = true"
          >
            <UiIcon name="Eraser" :size="16" :stroke-width="2" />
          </button>
        </div>
      </template>

      <template v-else>
        <div class="tool-cluster" role="toolbar" aria-label="Point editing">
          <button
            type="button"
            class="edit-tool is-active"
            aria-label="Move points"
            aria-pressed="true"
            title="Move points"
            @click="store.selectAnchor(null)"
          >
            <UiIcon name="Move" :size="16" :stroke-width="2" />
            <span>Move</span>
          </button>
        </div>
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

    <ConfirmDialog
      :open="clearConfirmOpen"
      title="Clear the canvas?"
      body="Every element on the artboard will be removed. You can still undo this change."
      confirm-label="Clear"
      @confirm="confirmClear"
      @cancel="clearConfirmOpen = false"
    />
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
  height: 12px;
  margin: 0 4px;
  background: var(--line);
}

.spacer {
  flex: 1;
}
</style>
