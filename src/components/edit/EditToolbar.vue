<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import { useEditStore } from '@/stores/edit'
import type { EditorTool } from '@/types/editor'

const store = useEditStore()
const {
  tool,
  selected,
  selectedIds,
  showGrid,
  showGuides,
  snap,
  vectorEditing,
} = storeToRefs(store)

const TOOLS: { id: EditorTool; label: string; icon: string; key: string }[] = [
  { id: 'select', label: 'Select', icon: 'MousePointer2', key: 'V' },
  { id: 'pen', label: 'Pen', icon: 'PenTool', key: 'P' },
]

type ShapeTool = 'line' | 'rect' | 'circle'

const SHAPE_TOOLS: { id: ShapeTool; label: string; icon: string; key: string }[] = [
  { id: 'line', label: 'Line', icon: 'Minus', key: 'L' },
  { id: 'rect', label: 'Rectangle', icon: 'Square', key: 'R' },
  { id: 'circle', label: 'Ellipse', icon: 'Circle', key: 'C' },
]

const isShapeTool = (value: EditorTool): value is ShapeTool =>
  value === 'line' || value === 'rect' || value === 'circle'

/** The dropdown keeps showing the last shape chosen while Select/Pen are active. */
const lastShape = ref<ShapeTool>(isShapeTool(tool.value) ? tool.value : 'rect')
const activeShape = computed(
  () => SHAPE_TOOLS.find((entry) => entry.id === lastShape.value) ?? SHAPE_TOOLS[0],
)

watch(tool, (next) => {
  if (isShapeTool(next)) lastShape.value = next
  shapeMenuOpen.value = false
})

const shapeMenuOpen = ref(false)
const shapeTrigger = ref<HTMLButtonElement | null>(null)
const shapeMenu = ref<HTMLElement | null>(null)
const shapeMenuStyle = ref<Record<string, string>>({})
const shapeMenuPositioned = ref(false)

const SHAPE_MENU_WIDTH = 200

/** Same fixed, edge-aware popup as the sidebar selects. */
const updateShapeMenu = () => {
  const trigger = shapeTrigger.value
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  const gap = 4
  const edge = 8
  const width = SHAPE_MENU_WIDTH
  const height = shapeMenu.value?.offsetHeight ?? 0
  let top = rect.bottom + gap
  if (height && top + height > window.innerHeight - edge) {
    const above = rect.top - gap - height
    top = above >= edge ? above : Math.max(edge, window.innerHeight - edge - height)
  }
  const left = Math.min(
    Math.max(edge, rect.left),
    Math.max(edge, window.innerWidth - edge - width),
  )
  shapeMenuStyle.value = {
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
  }
}

const toggleShapeMenu = () => {
  shapeMenuOpen.value = !shapeMenuOpen.value
}

const closeShapeMenu = (refocus = false) => {
  shapeMenuOpen.value = false
  if (refocus) shapeTrigger.value?.focus()
}

const chooseShape = (id: ShapeTool) => {
  setTool(id)
  shapeMenuOpen.value = false
}

const onShapePointerDown = (event: PointerEvent) => {
  const node = event.target as Node
  if (shapeMenu.value?.contains(node) || shapeTrigger.value?.contains(node)) return
  closeShapeMenu()
}

const onShapeKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeShapeMenu(true)
}

watch(shapeMenuOpen, async (open) => {
  if (open) {
    document.addEventListener('pointerdown', onShapePointerDown, true)
    document.addEventListener('keydown', onShapeKeydown)
    window.addEventListener('scroll', updateShapeMenu, true)
    window.addEventListener('resize', updateShapeMenu)
    shapeMenuPositioned.value = false
    await nextTick()
    if (!shapeMenuOpen.value) return
    updateShapeMenu()
    shapeMenuPositioned.value = true
  } else {
    document.removeEventListener('pointerdown', onShapePointerDown, true)
    document.removeEventListener('keydown', onShapeKeydown)
    window.removeEventListener('scroll', updateShapeMenu, true)
    window.removeEventListener('resize', updateShapeMenu)
    shapeMenuPositioned.value = false
    shapeMenuStyle.value = {}
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onShapePointerDown, true)
  document.removeEventListener('keydown', onShapeKeydown)
  window.removeEventListener('scroll', updateShapeMenu, true)
  window.removeEventListener('resize', updateShapeMenu)
})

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

const canTransform = computed(() => selectedIds.value.length > 0)
const canAlign = computed(() => selectedIds.value.length >= 2)
const canDistribute = computed(() => selectedIds.value.length >= 3)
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

          <div class="shape-tool">
            <button
              type="button"
              class="tool-button shape-button"
              :class="{ 'is-active': tool === activeShape.id }"
              :title="`${activeShape.label} (${activeShape.key})`"
              :aria-label="activeShape.label"
              :aria-pressed="tool === activeShape.id"
              @click="setTool(activeShape.id)"
            >
              <UiIcon :name="activeShape.icon" :size="16" :stroke-width="2" />
            </button>
            <button
              ref="shapeTrigger"
              type="button"
              class="shape-caret"
              :class="{ 'is-open': shapeMenuOpen }"
              title="Choose shape"
              aria-label="Choose shape"
              aria-haspopup="listbox"
              :aria-expanded="shapeMenuOpen"
              @click="toggleShapeMenu"
            >
              <UiIcon name="ChevronDown" :size="12" :stroke-width="2" />
            </button>
          </div>

          <Teleport to="body">
            <div
              v-if="shapeMenuOpen"
              ref="shapeMenu"
              class="shape-menu"
              :class="{ 'is-positioned': shapeMenuPositioned }"
              :style="shapeMenuStyle"
              role="listbox"
              aria-label="Shapes"
            >
              <button
                v-for="shape in SHAPE_TOOLS"
                :key="shape.id"
                type="button"
                class="shape-option"
                :class="{ 'is-selected': tool === shape.id }"
                role="option"
                :aria-selected="tool === shape.id"
                @click="chooseShape(shape.id)"
              >
                <span class="shape-option-icon" aria-hidden="true">
                  <UiIcon :name="shape.icon" :size="14" :stroke-width="2" />
                </span>
                <span class="shape-option-label">{{ shape.label }}</span>
                <span class="shape-shortcut">{{ shape.key }}</span>
              </button>
            </div>
          </Teleport>
        </div>

        <template v-if="selectedIds.length">
          <span class="divider" aria-hidden="true" />

          <div
            class="tool-cluster"
            role="group"
            aria-label="Align and transform selection"
          >
            <button
              v-for="action in ALIGN_ACTIONS"
              :key="action.mode"
              type="button"
              class="tool-button"
              :disabled="!canAlign"
              :title="action.label"
              :aria-label="action.label"
              @click="store.alignSelection(action.mode)"
            >
              <UiIcon :name="action.icon" :size="16" :stroke-width="2" />
            </button>
            <button
              v-for="action in DISTRIBUTE_ACTIONS"
              :key="action.axis"
              type="button"
              class="tool-button"
              :disabled="!canDistribute"
              :title="action.label"
              :aria-label="action.label"
              @click="store.distributeSelection(action.axis)"
            >
              <UiIcon :name="action.icon" :size="16" :stroke-width="2" />
            </button>
            <span class="divider" aria-hidden="true" />
            <button
              type="button"
              class="tool-button"
              :disabled="!canTransform"
              title="Flip horizontal"
              aria-label="Flip horizontal"
              @click="store.flipSelection('horizontal')"
            >
              <UiIcon name="FlipHorizontal" :size="16" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="tool-button"
              :disabled="!canTransform"
              title="Flip vertical"
              aria-label="Flip vertical"
              @click="store.flipSelection('vertical')"
            >
              <UiIcon name="FlipVertical" :size="16" :stroke-width="2" />
            </button>
          </div>
        </template>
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
  margin: 0;
  background: var(--line);
}

.spacer {
  flex: 1;
}

/* The shape tool splits into a standard 32px button and a separate caret,
   half as wide, with a 2px gap between them. */
.shape-tool {
  display: flex;
  align-items: center;
  gap: 2px;
}

.shape-caret {
  display: grid;
  flex: 0 0 16px;
  width: 16px;
  height: 32px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.shape-caret:hover,
.shape-caret.is-open {
  background: var(--hover-fill);
  color: var(--ink);
}

.shape-caret svg {
  transition: transform 160ms ease;
}

.shape-caret[aria-expanded='true'] svg {
  transform: rotate(180deg);
}

/* Same popup card as FormSelect and the sidebar source menu. */
.shape-menu {
  position: fixed;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  padding: 4px;
  border-radius: 12px;
  background: var(--paper-card);
  box-shadow: 0 10px 24px rgba(27, 26, 22, 0.08);
  visibility: hidden;
}

.shape-menu.is-positioned {
  visibility: visible;
}

.shape-option {
  display: flex;
  align-items: center;
  gap: 0;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.shape-option:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.shape-option.is-selected {
  color: var(--accent);
}

.shape-option-icon {
  display: grid;
  flex: 0 0 32px;
  width: 32px;
  height: 100%;
  place-items: center;
}

.shape-option-icon svg {
  display: block;
  width: 14px;
  height: 14px;
}

.shape-option-label {
  flex: 1;
  font-size: 12px;
}

.shape-shortcut {
  margin-right: 8px;
  color: var(--muted);
  font-size: 12px;
}
</style>
