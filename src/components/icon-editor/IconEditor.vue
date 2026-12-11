<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import type { IconNode } from 'lucide'
import FormSelect from '@/components/FormSelect.vue'
import ColorPicker from '@/components/ColorPicker.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import EditCanvas from '@/components/edit/EditCanvas.vue'
import EditToolbar from '@/components/edit/EditToolbar.vue'
import UiIcon from '@/components/UiIcon.vue'
import {
  STROKE_MAX,
  STROKE_MIN,
  STROKE_STEP,
  clampStroke,
} from '@/constants/settings'
import { useLibraryStore, slugify } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { useEditStore } from '@/stores/edit'
import { elementsToNodes, nodesToElements } from '@/utils/icon-nodes'
import type {
  CustomCategoryId,
  IconPaint,
  LibraryId,
} from '@/types/icon'
import type { ImportWarning } from '@/types/import'

/**
 * One icon editor, shared by /import and /edit (and anything else that needs to
 * edit a 24 × 24 glyph). The geometry lives in the Edit document store, the
 * metadata lives here, and the page only decides what happens on save.
 */
const props = withDefaults(
  defineProps<{
    initialNodes: IconNode
    paint: IconPaint
    initialName: string
    initialLibraryId: LibraryId
    initialCategoryId?: CustomCategoryId | null
    /** Import may target the shipped Lucide set; edit stays in user libraries. */
    allowBuiltinLibrary?: boolean
    warnings?: ImportWarning[]
    /** Ignore this icon when checking duplicate names (rename in place). */
    ignoreName?: string | null
    saveLabel?: string
    cancelLabel?: string
  }>(),
  {
    initialCategoryId: null,
    allowBuiltinLibrary: false,
    warnings: () => [],
    ignoreName: null,
    saveLabel: 'Save',
    cancelLabel: 'Cancel',
  },
)

const emit = defineEmits<{
  save: [
    payload: {
      name: string
      libraryId: LibraryId
      categoryId: CustomCategoryId | null
      nodes: IconNode
      paint: IconPaint
    },
  ]
  cancel: []
}>()

const library = useLibraryStore()
const settings = useSettingsStore()
const editor = useEditStore()
const { customCategories, libraries, customLibraries } = storeToRefs(library)
const { color, paint, strokeWidth, selected, elementBounds } =
  storeToRefs(editor)
const {
  cornerRadius,
  cornerRadii,
  mixedCorners,
  cornerFieldsVisible,
  radiusLimit,
  sizeLinked,
} = storeToRefs(editor)
const {
  vectorEditId,
  vertexPosition,
  vertexRadius,
  vertexRadiusLimit,
  vertexRoundable,
} = storeToRefs(editor)

const editingVector = computed(() => vectorEditId.value !== null)

/** The inspector always lists Color/Layout/Corner/Stroke; availability is CSS only. */
const hasSelection = computed(() => selected.value !== null)
const selectionIsRect = computed(() => selected.value?.kind === 'rect')
const canEditRadius = computed(
  () => hasSelection.value && selectionIsRect.value,
)
/** Minimal hint explaining the disabled corner field on shapes without corners. */
const cornerHint = computed(() =>
  hasSelection.value && !canEditRadius.value ? 'No corners' : undefined,
)
const canEditStroke = computed(
  () => hasSelection.value && paint.value === 'stroke',
)

/** Focusing an input selects its current value so typing replaces it. */
const selectAllText = (event: Event): void => {
  const input = event.target as HTMLInputElement | null
  if (input && input.value) input.select()
}

/**
 * Commits every valid number to the store but leaves the typed text (like "1.")
 * in place while the field has focus, so decimals can be entered past the point
 * where the store would normalize them.
 */
const commitNumber = (
  event: Event,
  apply: (value: number) => void,
): void => {
  const input = event.target as HTMLInputElement
  const raw = input.value
  const value = Number(raw)
  if (raw.trim() !== '' && Number.isFinite(value)) apply(value)
  nextTick(() => {
    if (document.activeElement === input) input.value = raw
  })
}

const name = ref(props.initialName)
const libraryId = ref<LibraryId>(props.initialLibraryId)
const categoryId = ref<CustomCategoryId | null>(props.initialCategoryId ?? null)
const creatingLibrary = ref(false)
const creatingCategory = ref(false)
const newLibraryLabel = ref('')
const newCategoryLabel = ref('')
const libraryInput = ref<HTMLInputElement | null>(null)
const categoryInput = ref<HTMLInputElement | null>(null)

/** Each column owns its scroller so an overlay thumb can sit on its edge. */
const propertiesViewport = ref<HTMLElement | null>(null)
const stageViewport = ref<HTMLElement | null>(null)
const formViewport = ref<HTMLElement | null>(null)

/** Appearance controls: the inspector's field — a small label over one well. */
const colorField = ref<HTMLElement | null>(null)
const pickerOpen = ref(false)

/** Hex text tracks the canvas color; typed edits only commit when valid. */
const hexDraft = ref(color.value.toUpperCase())

watch(color, (next) => {
  hexDraft.value = next.toUpperCase()
})

const togglePicker = () => {
  pickerOpen.value = !pickerOpen.value
}

const closePicker = () => {
  pickerOpen.value = false
}

const applyPickerColor = (next: string) => {
  editor.color = next
}

const onHexInput = (event: Event): void => {
  hexDraft.value = (event.target as HTMLInputElement).value
}

const commitHex = () => {
  const raw = hexDraft.value.trim().replace(/^#/, '')
  const full =
    raw.length === 3 ? [...raw].map((part) => part + part).join('') : raw
  if (/^[0-9a-fA-F]{6}$/.test(full)) {
    editor.color = `#${full.toLowerCase()}`
    return
  }
  hexDraft.value = color.value.toUpperCase()
}

const sizeValue = (axis: 'width' | 'height'): string => {
  const bounds = elementBounds.value
  return bounds ? String(Number(bounds[axis].toFixed(2))) : ''
}

/** Empty value + "0" placeholder when nothing is selected. */
const sizeFieldValue = (axis: 'width' | 'height'): string =>
  hasSelection.value ? sizeValue(axis) : ''

/** Linked mode keeps the selection's aspect ratio while one side is typed. */
const applySize = (axis: 'width' | 'height', value: number): void => {
  const bounds = editor.elementBounds
  if (!bounds) return
  if (!sizeLinked.value) {
    if (axis === 'width') editor.setElementSize(value, bounds.height)
    else editor.setElementSize(bounds.width, value)
    return
  }
  const ratio = bounds.height > 0 ? bounds.width / bounds.height : 1
  if (axis === 'width') editor.setElementSize(value, value / ratio)
  else editor.setElementSize(value * ratio, value)
}

const toggleSizeLink = (): void => {
  sizeLinked.value = !sizeLinked.value
}

const setSizeField = (axis: 'width' | 'height', event: Event): void => {
  if (!hasSelection.value || !elementBounds.value) return
  commitNumber(event, (value) => applySize(axis, value))
}

const resetSizeField = (axis: 'width' | 'height', event: Event): void => {
  ;(event.target as HTMLInputElement).value = sizeFieldValue(axis)
}

const strokeFieldValue = (): string => {
  if (!hasSelection.value) return ''
  return paint.value === 'stroke' ? String(Number(strokeWidth.value.toFixed(2))) : '0'
}

const setStrokeFromField = (event: Event): void => {
  if (!canEditStroke.value) return
  commitNumber(event, (value) => {
    editor.strokeWidth = clampStroke(value)
  })
}

const resetStrokeField = (event: Event): void => {
  ;(event.target as HTMLInputElement).value = strokeFieldValue()
}

/** Linked mode edits every corner at once; the four fields edit them apart. */
const radiusValue = (): string =>
  String(Number((cornerRadius.value ?? 0).toFixed(2)))

/**
 * Nothing selected -> empty (placeholder "0"). Non-rect geometry cannot carry
 * radii, so it stays a grey disabled "0"; split corners show a "Mixed" gap.
 */
const radiusFieldValue = (): string => {
  if (!hasSelection.value) return ''
  if (!canEditRadius.value) return '0'
  return mixedCorners.value ? '' : radiusValue()
}

const setRadiusFromField = (event: Event): void => {
  if (!canEditRadius.value) return
  commitNumber(event, (value) => editor.setCornerRadius(value))
}

const resetRadiusField = (event: Event): void => {
  ;(event.target as HTMLInputElement).value = radiusFieldValue()
}

/** The four corner fields, in the same order they read on the panel. */
const CORNERS = [
  { index: 0, label: 'Top-left', icon: 'CornerUpLeft' },
  { index: 1, label: 'Top-right', icon: 'CornerUpRight' },
  { index: 3, label: 'Bottom-left', icon: 'CornerDownLeft' },
  { index: 2, label: 'Bottom-right', icon: 'CornerDownRight' },
] as const

const cornerValue = (index: number): string =>
  String(Number((cornerRadii.value[index] ?? 0).toFixed(2)))

const setCornerFromField = (index: number, event: Event) => {
  if (!canEditRadius.value) return
  commitNumber(event, (value) => editor.setCornerRadiusAt(index, value))
}

/** Empty or half-typed values fall back to what the store actually holds. */
const resetCornerField = (index: number, event: Event) => {
  ;(event.target as HTMLInputElement).value = cornerValue(index)
}

/** Normal mode: top-left position of the selection (or the object itself). */
const positionValue = (axis: 'x' | 'y'): string => {
  const value = editor.selectionPosition[axis]
  return value === undefined ? '' : String(Number(value.toFixed(1)))
}

/** "0" without a selection, "Mixed" when the selected objects differ. */
const positionPlaceholder = (axis: 'x' | 'y'): string | undefined => {
  if (!hasSelection.value) return '0'
  return editor.selectionPosition[axis] === undefined ? 'Mixed' : undefined
}

const setPositionFromField = (axis: 'x' | 'y', event: Event): void => {
  if (!hasSelection.value) return
  commitNumber(event, (value) => editor.setSelectionPosition(axis, value))
}

const resetPositionField = (axis: 'x' | 'y', event: Event): void => {
  ;(event.target as HTMLInputElement).value = positionValue(axis)
}

const nudgePosition = (axis: 'x' | 'y', event: KeyboardEvent): void => {
  if (!hasSelection.value) return
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  if (event.metaKey || event.ctrlKey) return
  event.preventDefault()
  const step = event.altKey ? 0.1 : event.shiftKey ? 1 : 0.5
  const delta = event.key === 'ArrowUp' ? step : -step
  // The store moves the whole selection, matching the canvas arrows.
  editor.nudge(axis === 'x' ? delta : 0, axis === 'y' ? delta : 0)
  ;(event.target as HTMLInputElement).value = positionValue(axis)
}

/** Point editing: the picked vertex's absolute position and corner radius. */
const vertexPoint = (axis: 'x' | 'y'): string => {
  if (!editor.selectedPoints.length) return '0'

  const value = editor.selectedPointPosition[axis]
  return value === undefined ? '' : String(Number(value.toFixed(2)))
}

/** "Mixed" while the picked points differ; never a sentence in the disabled field. */
const vertexPointPlaceholder = (axis: 'x' | 'y'): string | undefined => {
  if (!editor.selectedPoints.length) return undefined
  return editor.selectedPointPosition[axis] === undefined ? 'Mixed' : undefined
}

const setVertexPoint = (axis: 'x' | 'y', event: Event): void => {
  if (!editor.selectedPoints.length) return
  commitNumber(event, (value) => editor.setSelectedPointsPosition(axis, value))
}

const resetVertexPoint = (axis: 'x' | 'y', event: Event): void => {
  ;(event.target as HTMLInputElement).value = vertexPoint(axis)
}

const vertexRadiusValue = (): string =>
  String(Number((vertexRadius.value ?? 0).toFixed(2)))

const setVertexRadiusFromField = (event: Event): void => {
  if (!vertexRoundable.value) return
  commitNumber(event, (value) => editor.setVertexRadius(value))
}

const resetVertexRadiusField = (event: Event): void => {
  ;(event.target as HTMLInputElement).value = vertexRadiusValue()
}

const toggleCorners = () => {
  editor.setCornerFieldsVisible(!cornerFieldsVisible.value)
}

/**
 * Arrow keys step numeric fields like Figma: 0.5 by default, 1 with Shift and
 * a finer 0.1 with Alt/Option. Color is deliberately left alone.
 */
const nudgeNumber = (
  event: KeyboardEvent,
  fallback: () => number,
  apply: (value: number) => void,
): void => {
  const input = event.target as HTMLInputElement | null
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  if (!input || (input.type !== 'text' && input.type !== 'number')) return
  if (event.metaKey || event.ctrlKey) return
  event.preventDefault()
  const typed = Number.parseFloat(input.value)
  const base = Number.isFinite(typed) ? typed : fallback()
  if (!Number.isFinite(base)) return
  const step = event.altKey ? 0.1 : event.shiftKey ? 1 : 0.5
  const direction = event.key === 'ArrowUp' ? 1 : -1
  apply(Math.round((base + direction * step) * 100) / 100)
  nextTick(() => input.select())
}

const nudgeSize = (axis: 'width' | 'height', event: KeyboardEvent): void => {
  const bounds = editor.elementBounds
  if (!bounds) return
  nudgeNumber(
    event,
    () => bounds[axis],
    (value) => applySize(axis, value),
  )
}

const nudgeRadius = (event: KeyboardEvent): void => {
  nudgeNumber(
    event,
    () => cornerRadius.value ?? 0,
    (value) => editor.setCornerRadius(value),
  )
}

const nudgeCorner = (index: number, event: KeyboardEvent): void => {
  nudgeNumber(
    event,
    () => cornerRadii.value[index] ?? 0,
    (value) => editor.setCornerRadiusAt(index, value),
  )
}

const nudgeStroke = (event: KeyboardEvent): void => {
  nudgeNumber(
    event,
    () => strokeWidth.value,
    (value) => {
      editor.strokeWidth = Math.min(
        STROKE_MAX,
        Math.max(STROKE_MIN, Math.round(value * 100) / 100),
      )
    },
  )
}

const nudgeVertexPoint = (axis: 'x' | 'y', event: KeyboardEvent): void => {
  if (!editor.selectedPoints.length) return
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  if (event.metaKey || event.ctrlKey) return
  event.preventDefault()
  const step = event.altKey ? 0.1 : event.shiftKey ? 1 : 0.5
  const delta = event.key === 'ArrowUp' ? step : -step
  editor.nudge(axis === 'x' ? delta : 0, axis === 'y' ? delta : 0)
  ;(event.target as HTMLInputElement).value = vertexPoint(axis)
}

const nudgeVertexRadius = (event: KeyboardEvent): void => {
  nudgeNumber(
    event,
    () => vertexRadius.value ?? 0,
    (value) => editor.setVertexRadius(value),
  )
}

const destinationOptions = computed(() => {
  // Edit normally only targets user libraries. The one exception is a custom
  // icon saved into a builtin library: keep that library selectable so the icon
  // can be edited in place instead of silently being moved.
  const scope = props.allowBuiltinLibrary
    ? libraries.value
    : [
        ...customLibraries.value,
        ...libraries.value.filter(
          (item) =>
            item.builtin &&
            item.id === props.initialLibraryId &&
            libraryId.value === props.initialLibraryId,
        ),
      ]
  return scope.map((item) => ({ value: item.id, label: item.label }))
})

const currentLibrary = computed(() =>
  libraries.value.find((item) => item.id === libraryId.value),
)

const categoriesOf = (id: LibraryId) =>
  customCategories.value.filter((category) => category.libraryId === id)

const categoryOptions = computed(() => [
  { value: '', label: 'All' },
  ...categoriesOf(libraryId.value).map((category) => ({
    value: category.id,
    label: category.label,
  })),
])

/** The canvas follows the live document. */
const nodes = computed(() => elementsToNodes(editor.elements))

const nameTaken = computed(() => {
  const trimmed = name.value.trim()
  if (!trimmed) return false
  const next = slugify(trimmed)
  return library.iconsOf(libraryId.value).some((icon) => {
    if (
      props.ignoreName &&
      icon.name === props.ignoreName &&
      icon.custom?.libraryId === props.initialLibraryId
    ) {
      return false
    }
    return slugify(icon.name) === next
  })
})

const nameError = computed(() => {
  if (!name.value.trim()) return null
  if (!nameTaken.value) return null
  return `“${name.value.trim()}” already exists in ${currentLibrary.value?.label ?? 'this library'}.`
})

const canSave = computed(
  () =>
    Boolean(name.value.trim()) &&
    !nameError.value &&
    nodes.value.length > 0,
)

const selectLibrary = (value: string) => {
  libraryId.value = value as LibraryId
  categoryId.value = null
}

const selectCategory = (value: string) => {
  categoryId.value = (value || null) as CustomCategoryId | null
}

const startCreatingLibrary = () => {
  creatingLibrary.value = true
  newLibraryLabel.value = ''
  nextTick(() => libraryInput.value?.focus())
}

const startCreatingCategory = () => {
  creatingCategory.value = true
  newCategoryLabel.value = ''
  nextTick(() => categoryInput.value?.focus())
}

const commitLibrary = () => {
  const created = library.createLibrary(newLibraryLabel.value)
  creatingLibrary.value = false
  newLibraryLabel.value = ''
  if (!created) return
  libraryId.value = created.id
  categoryId.value = null
}

const commitCategory = () => {
  const created = library.createCategory(newCategoryLabel.value, libraryId.value)
  creatingCategory.value = false
  newCategoryLabel.value = ''
  if (created) categoryId.value = created.id
}

const save = () => {
  if (!canSave.value) return
  emit('save', {
    name: name.value.trim(),
    libraryId: libraryId.value,
    categoryId: categoryId.value,
    nodes: nodes.value,
    paint: editor.paint,
  })
}

const cancel = () => emit('cancel')

const onKeydown = (event: KeyboardEvent) => {
  const target = event.target instanceof Element ? event.target : null
  if (target?.matches('input, textarea, select, [contenteditable="true"]')) {
    return
  }
  if (event.key === 'Escape') {
    // The canvas consumes Escape while editing points or using another tool.
    if (event.defaultPrevented || editor.vectorEditId || editor.tool !== 'select') {
      return
    }
    cancel()
    return
  }
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    save()
  }
}

onMounted(() => {
  const scope = props.allowBuiltinLibrary
    ? libraries.value
    : [
        ...customLibraries.value,
        ...libraries.value.filter(
          (item) => item.builtin && item.id === props.initialLibraryId,
        ),
      ]
  let destination = scope.find((item) => item.id === props.initialLibraryId)?.id
  if (!destination) destination = scope[0]?.id

  // Editing always needs a user library to live in; create the same "Custom"
  // bucket the old review page used when none exists yet.
  if (!destination && !props.allowBuiltinLibrary) {
    destination = library.createLibrary('Custom')?.id
  }

  if (destination) libraryId.value = destination
  categoryId.value = categoriesOf(libraryId.value).some(
    (category) => category.id === props.initialCategoryId,
  )
    ? (props.initialCategoryId ?? null)
    : null

  editor.load(nodesToElements(props.initialNodes), props.paint)
  editor.color = settings.color
  editor.strokeWidth = settings.strokeWidth
  editor.setTool('select')
  editor.captureBaseline()

  nextTick(() => {
    window.addEventListener('keydown', onKeydown)
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <section class="icon-editor-page" aria-label="Icon editor">
    <aside class="editor-column editor-properties" aria-label="Icon style">
      <div ref="propertiesViewport" class="editor-column__scroll scroll-viewport">
        <div v-if="!editingVector" class="field">
          <div class="field-head">
            <span class="field-label">Position</span>
            <button
              v-if="hasSelection && !editor.positionAtBaseline"
              type="button"
              class="field-reset"
              title="Reset to the icon's original value"
              @click="editor.resetSelectionPosition()"
            >
              Reset
            </button>
          </div>

          <div class="size-row">
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <span class="input-prefix field-leading" aria-hidden="true">X</span>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                step="0.5"
                :disabled="!hasSelection"
                :value="hasSelection ? positionValue('x') : '0'"
                :placeholder="positionPlaceholder('x')"
                title="X-position"
                aria-label="Position x"
                @focus="selectAllText"
                @input="setPositionFromField('x', $event)"
                @blur="resetPositionField('x', $event)"
                @keydown="nudgePosition('x', $event)"
              />
            </label>
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <span class="input-prefix field-leading" aria-hidden="true">Y</span>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                step="0.5"
                :disabled="!hasSelection"
                :value="hasSelection ? positionValue('y') : '0'"
                :placeholder="positionPlaceholder('y')"
                title="Y-position"
                aria-label="Position y"
                @focus="selectAllText"
                @input="setPositionFromField('y', $event)"
                @blur="resetPositionField('y', $event)"
                @keydown="nudgePosition('y', $event)"
              />
            </label>
          </div>
        </div>

        <div v-if="editingVector" class="field">
          <div class="field-head">
            <span class="field-label">Point</span>
          <button
            type="button"
            class="field-reset"
            title="Reset to the icon's original value"
            v-if="vertexPosition && !editor.vertexPositionAtBaseline"
            @click="editor.resetVertexPosition()"
          >
            Reset
          </button>
        </div>

          <div class="size-row">
            <label
              class="input-box"
              :class="{ 'is-disabled': !editor.selectedPoints.length }"
            >
              <span class="input-prefix field-leading" aria-hidden="true">X</span>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                step="0.5"
                :disabled="!editor.selectedPoints.length"
                :value="vertexPoint('x')"
                :placeholder="vertexPointPlaceholder('x')"
                title="Point X-position"
                aria-label="Point x"
                @focus="selectAllText"
                @input="setVertexPoint('x', $event)"
                @blur="resetVertexPoint('x', $event)"
                @keydown="nudgeVertexPoint('x', $event)"
              />
            </label>
            <label
              class="input-box"
              :class="{ 'is-disabled': !editor.selectedPoints.length }"
            >
              <span class="input-prefix field-leading" aria-hidden="true">Y</span>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                step="0.5"
                :disabled="!editor.selectedPoints.length"
                :value="vertexPoint('y')"
                :placeholder="vertexPointPlaceholder('y')"
                title="Point Y-position"
                aria-label="Point y"
                @focus="selectAllText"
                @input="setVertexPoint('y', $event)"
                @blur="resetVertexPoint('y', $event)"
                @keydown="nudgeVertexPoint('y', $event)"
              />
            </label>
          </div>
        </div>

        <div v-if="editingVector && vertexRoundable" class="field">
          <div class="field-head">
            <span class="field-label">Corner radius</span>
          <button
            type="button"
            class="field-reset"
            title="Reset to the icon's original value"
            v-if="vertexRoundable && !editor.vertexRadiusAtBaseline"
            @click="editor.resetVertexRadius()"
          >
            Reset
          </button>
        </div>

          <label class="input-box">
            <span class="field-leading">
              <svg
                class="control-mark"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <path
                  d="M13 3H7a4 4 0 0 0-4 4v6"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
            </span>
            <input
              class="field-number"
              type="text"
              inputmode="decimal" autocomplete="off"
              min="0"
              :max="vertexRadiusLimit"
              step="0.5"
              :value="vertexRadiusValue()"
              title="Point corner radius"
              aria-label="Point corner radius"
              @focus="selectAllText"
              @input="setVertexRadiusFromField"
              @blur="resetVertexRadiusField"
              @keydown="nudgeVertexRadius"
            />
          </label>
        </div>

        <div class="field">
          <div class="field-head">
          <span class="field-label">Color</span>
          <button
            type="button"
            class="field-reset"
            title="Reset to the icon's original value"
            v-if="hasSelection && !editor.colorAtBaseline"
            @click="editor.resetColor()"
          >
            Reset
          </button>
        </div>

          <div ref="colorField" class="input-box color-field">
            <span class="field-leading">
              <button
                type="button"
                class="color-swatch swatch-custom"
                :class="{ 'is-open': pickerOpen }"
                title="Choose a color"
                aria-label="Choose a color"
                aria-haspopup="dialog"
                :aria-expanded="pickerOpen"
                @click="togglePicker"
              >
                <span
                  class="color-swatch__fill"
                  :style="{ backgroundColor: color }"
                />
              </button>
            </span>
            <input
              :value="hexDraft"
              type="text"
              class="color-hex"
              spellcheck="false"
              maxlength="7"
              placeholder="#1B1A16"
              title="Color"
              aria-label="Icon color"
              @focus="selectAllText"
              @input="onHexInput"
              @blur="commitHex"
              @keydown.enter.prevent="commitHex"
            />
          </div>

          <ColorPicker
            v-if="pickerOpen"
            :model-value="color"
            :anchor="colorField"
            @update:model-value="applyPickerColor"
            @close="closePicker"
          />
        </div>

        <div class="field">
          <div class="field-head">
          <span class="field-label">Layout</span>
          <button
            type="button"
            class="field-reset"
            title="Reset to the icon's original value"
            v-if="hasSelection && !editingVector && !editor.layoutAtBaseline"
            @click="editor.resetLayout()"
          >
            Reset
          </button>
        </div>

          <div class="size-row is-layout">
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <span class="input-prefix field-leading" aria-hidden="true">W</span>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                min="0.5"
                step="0.5"
                :disabled="!hasSelection"
                :value="sizeFieldValue('width')"
                placeholder="0"
                title="Width"
                aria-label="Width"
                @focus="selectAllText"
                @input="setSizeField('width', $event)"
                @blur="resetSizeField('width', $event)"
                @keydown="nudgeSize('width', $event)"
              />
            </label>
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <span class="input-prefix field-leading" aria-hidden="true">H</span>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                min="0.5"
                step="0.5"
                :disabled="!hasSelection"
                :value="sizeFieldValue('height')"
                placeholder="0"
                title="Height"
                aria-label="Height"
                @focus="selectAllText"
                @input="setSizeField('height', $event)"
                @blur="resetSizeField('height', $event)"
                @keydown="nudgeSize('height', $event)"
              />
            </label>
            <button
              type="button"
              class="size-link"
              :disabled="!hasSelection"
              :aria-pressed="sizeLinked"
              :title="
                sizeLinked ? 'Unlock aspect ratio' : 'Lock aspect ratio'
              "
              aria-label="Toggle linked width and height"
              @click="toggleSizeLink"
            >
              <UiIcon
                :name="sizeLinked ? 'Link' : 'LinkBroken'"
                :size="16"
                :stroke-width="2"
              />
            </button>
          </div>
        </div>

        <div class="field" :title="cornerHint">
          <div class="field-head">
            <span class="field-label">Corner radius</span>
          <button
            type="button"
            class="field-reset"
            title="Reset to the icon's original value"
            v-if="canEditRadius && !editor.radiiAtBaseline"
            @click="editor.resetRadii()"
          >
            Reset
          </button>
        </div>

          <div class="corner-row">
            <div class="corner-stack">
              <label
                class="input-box"
                :class="{ 'is-disabled': !canEditRadius }"
              >
                <span class="field-leading">
                  <UiIcon
                    name="Scan"
                    :size="16"
                    :stroke-width="2"
                    class="control-mark corner-mark"
                  />
                </span>
                <input
                  class="field-number"
                  :class="{ 'is-mixed': canEditRadius && mixedCorners }"
                  type="text"
                  inputmode="decimal" autocomplete="off"
                  min="0"
                  :max="radiusLimit"
                  step="0.5"
                  :disabled="!canEditRadius"
                  :placeholder="
                    canEditRadius && mixedCorners ? 'Mixed' : '0'
                  "
                  :value="radiusFieldValue()"
                  title="Corner radius"
                  :aria-label="
                    mixedCorners ? 'Corner radius (mixed)' : 'Corner radius'
                  "
                  @focus="selectAllText"
                  @input="setRadiusFromField"
                  @blur="resetRadiusField"
                  @keydown="nudgeRadius"
                />
              </label>

              <div
                v-if="selectionIsRect && cornerFieldsVisible"
                class="corner-grid"
              >
                <label
                  v-for="corner in CORNERS"
                  :key="corner.index"
                  class="input-box corner-field"
                >
                  <span class="field-leading">
                    <UiIcon
                      :name="corner.icon"
                      :size="16"
                      :stroke-width="2"
                      class="control-mark"
                    />
                  </span>
                  <input
                    class="field-number"
                    type="text"
                    inputmode="decimal" autocomplete="off"
                    min="0"
                    :max="radiusLimit"
                    step="0.5"
                    :value="cornerValue(corner.index)"
                    :title="`${corner.label} corner`"
                    :aria-label="`${corner.label} corner radius`"
                    @focus="selectAllText"
                    @input="setCornerFromField(corner.index, $event)"
                    @blur="resetCornerField(corner.index, $event)"
                    @keydown="nudgeCorner(corner.index, $event)"
                  />
                </label>
              </div>
            </div>

            <button
              v-if="selectionIsRect"
              type="button"
              class="corner-toggle"
              :aria-pressed="cornerFieldsVisible"
              :title="
                cornerFieldsVisible ? 'Uniform corners' : 'Individual corners'
              "
              aria-label="Toggle per-corner radius fields"
              @click="toggleCorners"
            >
              <UiIcon
                :name="cornerFieldsVisible ? 'Square' : 'Scan'"
                :size="16"
                :stroke-width="2"
              />
            </button>
          </div>
        </div>

        <div class="field">
          <div class="field-head">
          <span class="field-label">Stroke</span>
          <button
            type="button"
            class="field-reset"
            title="Reset to the icon's original value"
            v-if="canEditStroke && !editor.strokeAtBaseline"
            @click="editor.resetStroke()"
          >
            Reset
          </button>
        </div>

          <label class="input-box" :class="{ 'is-disabled': !canEditStroke }">
            <span class="field-leading">
              <svg
                class="control-mark stroke-mark"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <path d="M3 4.5h10" stroke-width="2" />
                <path d="M3 8h10" stroke-width="2" />
                <path d="M3 11.5h10" stroke-width="2" />
              </svg>
            </span>
            <input
              class="field-number"
              type="text"
              inputmode="decimal" autocomplete="off"
              :min="STROKE_MIN"
              :max="STROKE_MAX"
              :step="STROKE_STEP"
              :disabled="!canEditStroke"
              :value="strokeFieldValue()"
              placeholder="0"
              title="Stroke width"
              aria-label="Stroke width"
              @focus="selectAllText"
              @input="setStrokeFromField"
              @blur="resetStrokeField"
              @keydown="nudgeStroke"
            />
          </label>
        </div>
      </div>
      <OverlayScrollbar :target="propertiesViewport" />
    </aside>

    <section class="editor-stage" aria-label="Canvas">
      <div ref="stageViewport" class="editor-stage__scroll scroll-viewport">
        <div class="stage-stack">
          <EditCanvas />
          <EditToolbar :show-props="false" />
        </div>
      </div>
      <OverlayScrollbar :target="stageViewport" />
    </section>

    <aside class="editor-column editor-save" aria-label="Save">
      <form class="save-form" @submit.prevent="save">
        <div ref="formViewport" class="editor-column__scroll scroll-viewport">
          <ul v-if="warnings.length" class="warnings">
            <li v-for="warning in warnings" :key="warning.code">
              {{ warning.message }}
            </li>
          </ul>

          <div class="field-stack">
            <label class="field">
              <span class="field-label">Name</span>
              <input
                v-model="name"
                type="text"
                class="field-input"
                :class="{ 'is-invalid': nameTaken }"
                spellcheck="false"
                autocomplete="off"
                placeholder="icon-name"
              />
              <p v-if="nameError" class="field-error">{{ nameError }}</p>
            </label>

            <div class="field">
              <span class="field-label">Library</span>

              <div class="field-row">
                <FormSelect
                  v-if="!creatingLibrary"
                  :model-value="libraryId"
                  :options="destinationOptions"
                  label="Library"
                  @update:model-value="selectLibrary"
                />
                <input
                  v-else
                  ref="libraryInput"
                  v-model="newLibraryLabel"
                  type="text"
                  class="field-input"
                  placeholder="New library name"
                  @keydown.enter.prevent="commitLibrary"
                />
                <button
                  type="button"
                  class="field-action"
                  :class="{ 'is-confirm': creatingLibrary }"
                  :title="creatingLibrary ? 'Add library' : 'New library'"
                  :aria-label="creatingLibrary ? 'Add library' : 'New library'"
                  @click="creatingLibrary ? commitLibrary() : startCreatingLibrary()"
                >
                  <UiIcon :name="creatingLibrary ? 'Check' : 'Plus'" :size="16" />
                </button>
              </div>
            </div>

            <div class="field">
              <span class="field-label">Category</span>

              <div class="field-row">
                <FormSelect
                  v-if="!creatingCategory"
                  :model-value="categoryId ?? ''"
                  :options="categoryOptions"
                  label="Category"
                  @update:model-value="selectCategory"
                />
                <input
                  v-else
                  ref="categoryInput"
                  v-model="newCategoryLabel"
                  type="text"
                  class="field-input"
                  placeholder="New category name"
                  @keydown.enter.prevent="commitCategory"
                />
                <button
                  type="button"
                  class="field-action"
                  :class="{ 'is-confirm': creatingCategory }"
                  :title="creatingCategory ? 'Add category' : 'New category'"
                  :aria-label="creatingCategory ? 'Add category' : 'New category'"
                  @click="creatingCategory ? commitCategory() : startCreatingCategory()"
                >
                  <UiIcon :name="creatingCategory ? 'Check' : 'Plus'" :size="16" />
                </button>
              </div>
            </div>
          </div>

          <div class="form-actions">
            <button type="button" class="ghost" @click="cancel">
              {{ cancelLabel }}
            </button>
            <button type="submit" class="primary" :disabled="!canSave">
              {{ saveLabel }}
            </button>
          </div>
        </div>
      </form>
      <OverlayScrollbar :target="formViewport" />
    </aside>
  </section>
</template>

<style scoped>
/* The editor reuses the library's three-column frame, but the canvas gutters
   live on the sidebars: the middle column is the 760px sheet itself, and each
   side column owns both halves of the 48px divider band. The 24px breathing
   room on the outside keeps focus rings and selection shadows from being
   clipped by the column's overflow. */
.icon-editor-page {
  display: grid;
  grid-template-columns:
    calc(var(--sidebar-width) + var(--workspace-divider))
    minmax(0, 1fr)
    calc(var(--sidebar-width) + var(--workspace-divider));
  height: 100%;
  min-height: 0;
}

.editor-column {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.editor-column__scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* The viewport scrolls; it must never squeeze its content into the column. */
.editor-column__scroll > * {
  flex: 0 0 auto;
}

/* Both gutters belong to the column now: 24px of air on the window side so
   the field focus ring and selection shadow are never clipped, and 24px on
   the divider side so the controls stay off the hairline. */
.editor-properties .editor-column__scroll {
  gap: 16px;
  padding: 24px;
}

/* Appearance controls read like the inspector on the right: a small muted
   label and one quiet 36px well, so both columns share one language. */
.field {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.field-reset {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition:
    color 120ms ease,
    opacity 120ms ease;
}

/* Reset only appears while the pointer is over the field's title row. */
.field-head:hover .field-reset,
.field-head:focus-within .field-reset {
  opacity: 1;
  pointer-events: auto;
}

.field-reset:hover {
  color: var(--ink);
}

.field-label {
  display: block;
  min-height: 16px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 16px;
  letter-spacing: 0;
}

.field-leading {
  display: grid;
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  place-items: center;
  border-radius: 4px;
}

.field-leading > svg {
  width: 16px;
  height: 16px;
}

.input-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  cursor: text;
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 160ms ease;
}

.input-box:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.input-box:focus-within {
  border-color: var(--ink);
  background: var(--paper-raised);
  box-shadow: 0 0 0 3px rgba(27, 26, 22, 0.04);
}

.field-number {
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: inherit;
  font-size: var(--text-body);
  line-height: 36px;
  appearance: textfield;
}

.field-number::-webkit-outer-spin-button,
.field-number::-webkit-inner-spin-button {
  margin: 0;
  appearance: none;
}

.field-number:focus {
  outline: none;
}

.field-number:disabled {
  color: var(--muted);
  cursor: default;
}

.field-number::placeholder,
.color-hex::placeholder {
  color: var(--muted);
  opacity: 0.55;
}

/* Unavailable controls stay in place, muted, instead of disappearing. */
.input-box.is-disabled {
  background: var(--paper-card);
  cursor: not-allowed;
}

.input-box.is-disabled:hover {
  border-color: var(--line);
  background: var(--paper-card);
}

.input-box.is-disabled .field-number,
.input-box.is-disabled .color-hex {
  color: var(--muted);
  -webkit-text-fill-color: var(--muted);
  cursor: not-allowed;
}

.color-swatch.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* Split corners: the linked field stays empty and reads "Mixed". */
.field-number.is-mixed::placeholder {
  color: var(--muted);
  opacity: 1;
}

.input-prefix {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  line-height: 1;
}

/* The corner and stroke marks sit in the well, muted, like the W/H prefixes. */
.control-mark {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: var(--muted);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

/* The corner badge matches its toggle glyph exactly (16px, 2px stroke). */
.corner-mark {
  stroke-width: 2;
}

.color-field {
  gap: 8px;
}

.color-swatch {
  display: grid;
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}

.color-swatch__fill {
  width: 100%;
  height: 100%;
  border-radius: 4px;
}

.color-hex {
  flex: 1;
  min-width: 0;
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  line-height: 36px;
  text-overflow: ellipsis;
}

.color-hex:focus {
  outline: none;
}

.size-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

/* Layout adds the link toggle beside the two size fields. */
.size-row.is-layout {
  grid-template-columns: repeat(2, minmax(0, 1fr)) 36px;
}

.size-link {
  display: grid;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--muted);
  cursor: pointer;
  transition:
    border-color 140ms ease,
    color 140ms ease;
}

.size-link:hover:not(:disabled) {
  border-color: var(--line-strong);
  color: var(--ink);
}

.size-link:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.corner-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

/* The linked field and the four corners stack in one column so the grid lines
   up with the field above it rather than with the toggle. */
.corner-stack {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.corner-stack .input-box {
  width: 100%;
}

.corner-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

/* The corner toggle sits beside the fields: quiet, tinted while corners split. */
.corner-toggle {
  display: grid;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--muted);
  cursor: pointer;
  transition:
    border-color 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

.corner-toggle:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
  color: var(--ink);
}

/* The viewport owns the gutter: 24px on the top and left only. Its gap is
   zero because the warnings and the footer space themselves with margins. */
.editor-save .editor-column__scroll {
  gap: 0;
  padding: 24px 24px 0;
}

.editor-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

/* The same hairlines the library draws on its middle column's edges. */
.editor-stage::before,
.editor-stage::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(27, 26, 22, 0.05);
  pointer-events: none;
}

.editor-stage::before {
  left: 0;
}

.editor-stage::after {
  right: 0;
}

.editor-stage__scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* The stage's 24px frame; the canvas and toolbar fill whatever is left. */
.stage-stack {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  padding: 24px 24px 0;
}

.save-form {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  /* No horizontal padding here: the scroll viewport owns the left gutter. */
}

.field-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.warnings {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin: 0 0 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent) 7%, transparent);
  color: var(--ink);
  font-size: 12px;
  line-height: 1.5;
  list-style: none;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-label {
  display: block;
  min-height: 16px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 16px;
  letter-spacing: 0;
}

.field-error {
  margin: 0;
  color: var(--accent);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 1.4;
}

.field-input {
  width: 100%;
  height: 36px;
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: inherit;
  font-size: var(--text-body);
  /* Match the height so single-line text stays vertically centred. */
  line-height: 36px;
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 160ms ease;
}

.field-input:hover {
  border-color: var(--ink);
  background: var(--paper-raised);
}

/* Ant-style states with the ink theme: black border on hover; black border
   plus the search field's quiet ring while focused. */
.field-input:focus {
  border-color: var(--ink);
  background: var(--paper-raised);
  outline: none;
  box-shadow: 0 0 0 3px rgba(27, 26, 22, 0.04);
}

.field-input.is-invalid,
.field-input.is-invalid:focus {
  border-color: var(--accent);
}

.field-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.field-row .field-input {
  flex: 1;
  min-width: 0;
  width: auto;
}

/* The same bordered square as the old confirm button, with the caret's quiet
   plus so "New library" and "Add library" read as one control. */
.field-action {
  display: grid;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--muted);
  cursor: pointer;
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    color 160ms ease;
}

.field-action:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
  color: var(--ink);
}

/* In create mode the action confirms: the same button becomes a check. */
.field-action.is-confirm {
  color: var(--ink);
}

.ghost,
.primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: inherit;
  font-size: var(--text-body);
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease;
}

.ghost:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.primary:hover:not(:disabled) {
  border-color: var(--accent-press);
  background: var(--accent-press);
}

.primary:disabled {
  cursor: default;
  opacity: 0.4;
}

/* The save/cancel row follows the fields; 20px above the buttons. */
.form-actions {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 20px 0 24px;
}

.form-actions .ghost,
.form-actions .primary {
  width: 100%;
}
</style>
