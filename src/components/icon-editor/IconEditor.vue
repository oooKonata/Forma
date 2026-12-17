<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import type { IconNode } from 'lucide'
import FormSelect from '@/components/FormSelect.vue'
import ColorPicker from '@/components/ColorPicker.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import EditCanvas from '@/components/edit/EditCanvas.vue'
import EditToolbar from '@/components/edit/EditToolbar.vue'
import ElementList from '@/components/icon-editor/ElementList.vue'
import ExportDialog from '@/components/icon-editor/ExportDialog.vue'
import IconGlyph from '@/components/IconGlyph.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useToast } from '@/composables/useToast'
import {
  STROKE_MAX,
  STROKE_MIN,
  STROKE_STEP,
  clampStroke,
} from '@/constants/settings'
import { useLibraryStore, slugify } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { resolveIconWithChannels } from '@/utils/icon-channels'
import { useEditStore } from '@/stores/edit'
import { elementsToNodes, nodesToElements } from '@/utils/icon-nodes'
import type {
  CustomCategoryId,
  IconPaint,
  LibraryId,
} from '@/types/icon'
import type { PathElement } from '@/types/editor'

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
    /** Per-icon appearance; omitted = inherit the app settings. */
    initialFillColor?: string
    initialStrokeColor?: string
    initialFillOpacity?: number
    initialStrokeOpacity?: number
    initialStrokeWidth?: number
    initialFillEnabled?: boolean
    initialFillVisible?: boolean
    initialStrokeEnabled?: boolean
    initialStrokeVisible?: boolean
    initialAliases?: string[]
    /** Import may target the shipped Lucide set; edit stays in user libraries. */
    allowBuiltinLibrary?: boolean
    /** Ignore this icon when checking duplicate names (rename in place). */
    ignoreName?: string | null
    saveLabel?: string
    cancelLabel?: string
    /** Save failure reported by the host page (duplicate / read-only / empty). */
    saveError?: string
  }>(),
  {
    initialCategoryId: null,
    allowBuiltinLibrary: false,
    ignoreName: null,
    saveLabel: 'Save',
    cancelLabel: 'Cancel',
    saveError: '',
  },
)

const emit = defineEmits<{
  save: [
    payload: {
      name: string
      libraryId: LibraryId
      categoryId: CustomCategoryId | null
      nodes: IconNode
      aliases: string[]
      paint: IconPaint
      fillEnabled: boolean
      fillVisible: boolean
      strokeEnabled: boolean
      strokeVisible: boolean
      fillColor: string
      strokeColor: string
      fillOpacity: number
      strokeOpacity: number
      strokeWidth: number
    },
  ]
  cancel: []
  'update:dirty': [dirty: boolean]
}>()

const library = useLibraryStore()
const settings = useSettingsStore()
const editor = useEditStore()
const toast = useToast()
const { customCategories, libraries, customLibraries } = storeToRefs(library)
const {
  fillColor,
  strokeColor,
  fillOpacity,
  strokeOpacity,
  paint,
  strokeWidth,
  selected,
  selectedIds,
  elements,
  fillEnabled,
  fillVisible,
  strokeEnabled,
  strokeVisible,
} = storeToRefs(editor)
const {
  cornerRadius,
  cornerRadii,
  mixedCorners,
  cornerFieldsVisible,
  radiusLimit,
  sizeLinked,
} = storeToRefs(editor)
const { vectorEditId, vertexPosition } = storeToRefs(editor)

const editingVector = computed(() => vectorEditId.value !== null)

/** The inspector always lists Color/Layout/Corner/Stroke; availability is CSS only. */
const hasSelection = computed(() => selectedIds.value.length > 0)
const isMultiSelection = computed(() => selectedIds.value.length > 1)
const selectionIsRect = computed(
  () => !isMultiSelection.value && selected.value?.kind === 'rect',
)
/**
 * Corner radius is shared by both modes: a rect's four corners in normal mode,
 * or every picked corner while editing points.
 */
const canEditRadius = computed(() => {
  if (!hasSelection.value) return false
  if (editingVector.value) return editor.selectedPointsRoundable
  return selectionIsRect.value
})
/** Value shown by the single Corner radius field, mode-aware. */
const cornerMixed = computed(() =>
  editingVector.value ? editor.selectedPointsRadiusMixed : mixedCorners.value,
)
const cornerLimit = computed(() =>
  editingVector.value ? editor.selectedPointsRadiusLimit : radiusLimit.value,
)
const cornerAtBaseline = computed(() =>
  editingVector.value
    ? editor.selectedPointsRadiusAtBaseline
    : editor.radiiAtBaseline,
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

/**
 * A numeric field's focus session is one undo step: every live commit while the
 * field is focused folds into the hold, which closes on blur.
 */
let numberEditSnapshot = ''

const beginNumberEdit = (event: Event): void => {
  selectAllText(event)
  numberEditSnapshot = JSON.stringify(editor.elements)
  editor.beginHistoryHold()
}

const endNumberEdit = (event: Event, revert: () => string): void => {
  ;(event.target as HTMLInputElement).value = revert()
  editor.endHistoryHold()
}

const clampValue = (value: number, min?: number, max?: number): number => {
  let next = value
  if (min !== undefined) next = Math.max(min, next)
  if (max !== undefined) next = Math.min(max, next)
  return Math.round(next * 1000) / 1000
}

type NumberFieldOptions = {
  /** Semantic arrow step for this field (0.5 position/size, 1 radius, .25 stroke). */
  step: number
  /** Shift+arrow step; defaults to twice the base step. */
  shiftStep?: number
  min?: number
  max?: number
  revert: () => string
  apply: (value: number) => void
}

/** Enter commits and blurs; Escape reverts; arrows step the field's own unit. */
const onNumberFieldKeydown = (
  event: KeyboardEvent,
  options: NumberFieldOptions,
): void => {
  const input = event.target as HTMLInputElement
  if (event.key === 'Enter') {
    event.preventDefault()
    const value = Number(input.value)
    if (input.value.trim() !== '' && Number.isFinite(value)) {
      options.apply(clampValue(value, options.min, options.max))
    }
    input.blur()
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    const changed = numberEditSnapshot !== JSON.stringify(editor.elements)
    // Closing the hold first turns this session's live commits into one step,
    // then undo restores the value the field had on focus.
    editor.endHistoryHold()
    if (changed) editor.undo()
    input.value = options.revert()
    input.blur()
    return
  }
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  if (event.metaKey || event.ctrlKey) return
  event.preventDefault()

  const typed = Number.parseFloat(input.value)
  const fallback = Number(options.revert())
  const base = Number.isFinite(typed) ? typed : fallback
  if (!Number.isFinite(base)) return

  const step = event.altKey
    ? Math.min(0.1, options.step)
    : event.shiftKey
      ? (options.shiftStep ?? options.step * 2)
      : options.step
  const delta = event.key === 'ArrowUp' ? step : -step
  const next = clampValue(base + delta, options.min, options.max)
  options.apply(next)
  input.value = String(Number(next.toFixed(2)))
  nextTick(() => input.select())
}

const name = ref(props.initialName)
const aliasesText = ref((props.initialAliases ?? []).join(', '))
const parsedAliases = computed<string[]>(() => {
  const seen = new Set<string>()
  const list: string[] = []
  for (const raw of aliasesText.value.split(/[,，]/)) {
    const alias = raw.trim()
    if (!alias) continue
    const key = alias.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    list.push(alias)
  }
  return list
})
const aliasesKey = computed(() => parsedAliases.value.join('|'))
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
const formViewport = ref<HTMLElement | null>(null)

/** Fill / stroke paint wells: swatch, hex text and channel opacity. */
const fillField = ref<HTMLElement | null>(null)
const strokeFieldEl = ref<HTMLElement | null>(null)
const fillPickerOpen = ref(false)
const strokePickerOpen = ref(false)

/** Hex text tracks the document colour; typed edits only commit when valid. */
const fillHexDraft = ref(fillColor.value.toUpperCase())
const strokeHexDraft = ref(strokeColor.value.toUpperCase())

watch(fillColor, (next) => {
  fillHexDraft.value = next.toUpperCase()
})

watch(strokeColor, (next) => {
  strokeHexDraft.value = next.toUpperCase()
})

const toggleFillPicker = () => {
  fillPickerOpen.value = !fillPickerOpen.value
}

const closeFillPicker = () => {
  fillPickerOpen.value = false
}

const applyFillPickerColor = (next: string) => {
  editor.fillColor = next
}

const toggleStrokePicker = () => {
  strokePickerOpen.value = !strokePickerOpen.value
}

const closeStrokePicker = () => {
  strokePickerOpen.value = false
}

const applyStrokePickerColor = (next: string) => {
  editor.strokeColor = next
}

const parseHex = (raw: string): string | null => {
  const value = raw.trim().replace(/^#/, '')
  const full =
    value.length === 3 ? [...value].map((part) => part + part).join('') : value
  return /^[0-9a-fA-F]{6}$/.test(full) ? `#${full.toLowerCase()}` : null
}

const onFillHexInput = (event: Event): void => {
  fillHexDraft.value = (event.target as HTMLInputElement).value
}

const onStrokeHexInput = (event: Event): void => {
  strokeHexDraft.value = (event.target as HTMLInputElement).value
}

const commitFillHex = () => {
  const next = parseHex(fillHexDraft.value)
  if (next) {
    editor.fillColor = next
    return
  }
  fillHexDraft.value = fillColor.value.toUpperCase()
}

const commitStrokeHex = () => {
  const next = parseHex(strokeHexDraft.value)
  if (next) {
    editor.strokeColor = next
    return
  }
  strokeHexDraft.value = strokeColor.value.toUpperCase()
}

/** Channel opacity is edited as 0–100 % and stored as 0–1. */
const fillOpacityFieldValue = (): string => String(Math.round(fillOpacity.value * 100))
const strokeOpacityFieldValue = (): string =>
  String(Math.round(strokeOpacity.value * 100))

const setFillOpacityFromField = (event: Event): void => {
  commitNumber(event, (value) => {
    editor.fillOpacity = clampValue(value, 0, 100) / 100
  })
}

const setStrokeOpacityFromField = (event: Event): void => {
  commitNumber(event, (value) => {
    editor.strokeOpacity = clampValue(value, 0, 100) / 100
  })
}

const onFillOpacityKeydown = (event: KeyboardEvent): void => {
  onNumberFieldKeydown(event, {
    step: 1,
    shiftStep: 10,
    min: 0,
    max: 100,
    revert: fillOpacityFieldValue,
    apply: (value) => {
      editor.fillOpacity = clampValue(value, 0, 100) / 100
    },
  })
}

const onStrokeOpacityKeydown = (event: KeyboardEvent): void => {
  onNumberFieldKeydown(event, {
    step: 1,
    shiftStep: 10,
    min: 0,
    max: 100,
    revert: strokeOpacityFieldValue,
    apply: (value) => {
      editor.strokeOpacity = clampValue(value, 0, 100) / 100
    },
  })
}

const fillChanged = computed(
  () =>
    !editor.fillChannelAtBaseline ||
    !editor.fillColorAtBaseline ||
    !editor.fillOpacityAtBaseline,
)
const strokeChanged = computed(
  () =>
    !editor.strokeChannelAtBaseline ||
    !editor.strokeColorAtBaseline ||
    !editor.strokeOpacityAtBaseline ||
    !editor.strokeAtBaseline,
)

const resetFill = (): void => {
  editor.resetFillChannel()
  editor.resetFillColor()
  editor.resetFillOpacity()
}

const resetStroke = (): void => {
  editor.resetStrokeChannel()
  editor.resetStrokeColor()
  editor.resetStrokeOpacity()
  editor.resetStroke()
}

/* ---- paint channels ---- */
const addFillChannel = (): void => {
  editor.addChannel('fill')
}
const addStrokeChannel = (): void => {
  editor.addChannel('stroke')
}
const removeFillChannel = (): void => {
  editor.removeChannel('fill')
}
const removeStrokeChannel = (): void => {
  editor.removeChannel('stroke')
}
const toggleFillVisibility = (): void => {
  editor.toggleChannelVisible('fill')
}
const toggleStrokeVisibility = (): void => {
  editor.toggleChannelVisible('stroke')
}

/* ---- path / stroke detail controls ---- */
const selectedPathElements = computed(() =>
  selectedIds.value
    .map((id) => elements.value.find((element) => element.id === id))
    .filter((element): element is PathElement => element?.kind === 'path'),
)
const hasPathSelection = computed(() => selectedPathElements.value.length > 0)
const selectedPathsClosed = computed(() => {
  const paths = selectedPathElements.value
  if (!paths.length) return false
  return paths.every((path) => path.commands[path.commands.length - 1]?.type === 'Z')
})
const closePathLabel = computed(() =>
  selectedPathsClosed.value ? 'Open path' : 'Close path',
)
const canSimplifyPaths = computed(() =>
  selectedPathElements.value.some((path) => !(path.rawD && !path.commands.length)),
)
const simplifySelection = (): void => {
  const removed = editor.simplifySelectedPaths()
  if (removed > 0) {
    toast.showToast(
      `Simplified paths — removed ${removed} redundant command${removed === 1 ? '' : 's'}.`,
      'success',
    )
  } else {
    toast.showToast('Paths are already as simple as possible.')
  }
}
const centerSelection = (): void => {
  if (editor.centerContent()) {
    toast.showToast('Centered artwork in the 24 × 24 artboard.', 'success')
  } else if (!elements.value.some((element) => !element.hidden)) {
    toast.showToast('Nothing to center.')
  }
}

const STROKE_CAPS = ['butt', 'round', 'square'] as const
const STROKE_JOINS = ['miter', 'round', 'bevel'] as const

const dashDraft = ref('')
const dashEditing = ref(false)
const syncDashDraft = (): void => {
  if (dashEditing.value) return
  dashDraft.value =
    editor.selectionStrokeDasharray === 'mixed'
      ? ''
      : editor.selectionStrokeDasharray
}
watch(
  () => [editor.selectionStrokeDasharray, selectedIds.value.join(',')],
  syncDashDraft,
  { immediate: true },
)
const onDashInput = (event: Event): void => {
  dashDraft.value = (event.target as HTMLInputElement).value
  dashEditing.value = true
}
const commitDash = (): void => {
  if (!canEditStrokeStyle.value) return
  dashEditing.value = false
  editor.setSelectionStrokeDasharray(dashDraft.value)
  syncDashDraft()
}
const blurDashTarget = (event: KeyboardEvent): void => {
  ;(event.target as HTMLInputElement).blur()
}

const PREVIEW_SIZES = [16, 24, 32] as const

const strokeStyleEnabled = computed(
  () => hasSelection.value && strokeEnabled.value && strokeVisible.value,
)
const canEditStrokeStyle = strokeStyleEnabled

/**
 * Multi-selection size reads from the union box. When the selected objects have
 * different individual sizes the field shows an em dash instead of lying about
 * one of them; a typed value still applies to the whole box.
 */
const sizeMixed = (axis: 'width' | 'height'): boolean => {
  if (!isMultiSelection.value) return false
  const sizes = selectedIds.value
    .map((id) => {
      const element = elements.value.find((item) => item.id === id)
      return element ? editor.boundsOf(element)?.[axis] : undefined
    })
    .filter((value): value is number => value !== undefined)
  if (sizes.length < 2) return false
  const first = sizes[0]
  return sizes.some((value) => Math.abs(value - first) > 0.01)
}

const sizeValue = (axis: 'width' | 'height'): string => {
  const bounds = editor.selectionBounds
  return bounds ? String(Number(bounds[axis].toFixed(2))) : ''
}

/** Empty value plus a placeholder when nothing is selected or sizes differ. */
const sizeFieldValue = (axis: 'width' | 'height'): string =>
  hasSelection.value && !sizeMixed(axis) ? sizeValue(axis) : ''

const sizePlaceholder = (axis: 'width' | 'height'): string | undefined => {
  if (!hasSelection.value) return '0'
  return sizeMixed(axis) ? '—' : undefined
}

/** Linked mode keeps the selection's aspect ratio while one side is typed. */
const applySize = (axis: 'width' | 'height', value: number): void => {
  const bounds = editor.selectionBounds
  if (!bounds) return
  const next = Math.max(0.5, value)
  if (!sizeLinked.value) {
    if (axis === 'width') editor.setSelectionBox({ width: next })
    else editor.setSelectionBox({ height: next })
    return
  }
  const ratio = bounds.height > 0 ? bounds.width / bounds.height : 1
  if (axis === 'width') {
    editor.setSelectionBox({ width: next, height: next / ratio })
  } else {
    editor.setSelectionBox({ width: next * ratio, height: next })
  }
}

const toggleSizeLink = (): void => {
  sizeLinked.value = !sizeLinked.value
}

const setSizeField = (axis: 'width' | 'height', event: Event): void => {
  if (!hasSelection.value || !editor.selectionBounds) return
  commitNumber(event, (value) => applySize(axis, value))
}

const onSizeKeydown = (axis: 'width' | 'height', event: KeyboardEvent): void => {
  const bounds = editor.selectionBounds
  if (!bounds) return
  onNumberFieldKeydown(event, {
    step: 0.5,
    min: 0.5,
    revert: () => sizeFieldValue(axis),
    apply: (value) => applySize(axis, value),
  })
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

const onStrokeKeydown = (event: KeyboardEvent): void => {
  if (!canEditStroke.value) return
  onNumberFieldKeydown(event, {
    step: STROKE_STEP,
    min: STROKE_MIN,
    max: STROKE_MAX,
    revert: strokeFieldValue,
    apply: (value) => {
      editor.strokeWidth = clampStroke(value)
    },
  })
}

const OPACITY_MIN = 0
const OPACITY_MAX = 100
const OPACITY_STEP = 1

/** Opacity is edited as a 0–100 percentage but stored on the element as 0–1. */
const selectionOpacity = computed((): number | null => {
  if (!hasSelection.value) return null
  const values = editor.selectedOpacityValues
  if (!values.length) return null
  const first = values[0]
  return values.every((v) => v === first) ? first : null
})

const opacityMixed = computed(
  () => hasSelection.value && selectionOpacity.value === null,
)

/** True when every selected element sits at its baseline opacity. */
const opacityAtBaseline = computed<boolean>(() => {
  if (!hasSelection.value) return true
  const base = editor.baseline
  if (!base) return true
  return editor.selectedElements.every((element) => {
    const original = base.elements[element.id]
    if (!original) return true
    return (element.style?.opacity ?? 1) === (original.style?.opacity ?? 1)
  })
})

const opacityFieldValue = (): string => {
  if (!hasSelection.value) return ''
  const value = selectionOpacity.value
  return value === null ? '' : String(Math.round(value * 100))
}

const setOpacityFromField = (event: Event): void => {
  if (!hasSelection.value) return
  commitNumber(event, (value) => {
    editor.setSelectionOpacity(clampValue(value, OPACITY_MIN, OPACITY_MAX) / 100)
  })
}

const onOpacityKeydown = (event: KeyboardEvent): void => {
  if (!hasSelection.value) return
  onNumberFieldKeydown(event, {
    step: OPACITY_STEP,
    min: OPACITY_MIN,
    max: OPACITY_MAX,
    revert: opacityFieldValue,
    apply: (value) => {
      editor.setSelectionOpacity(clampValue(value, OPACITY_MIN, OPACITY_MAX) / 100)
    },
  })
}

/** Linked mode edits every corner at once; the four fields edit them apart. */
const radiusValue = (): string => {
  const value = editingVector.value
    ? (editor.selectedPointsRadius ?? 0)
    : (cornerRadius.value ?? 0)
  return String(Number(value.toFixed(2)))
}

/**
 * Nothing selected -> empty (placeholder "0"). Geometry without corners stays a
 * grey disabled "0"; mixed corners show an empty "Mixed" gap.
 */
const radiusFieldValue = (): string => {
  if (!hasSelection.value) return ''
  if (!canEditRadius.value) return '0'
  if (cornerMixed.value) return ''
  return radiusValue()
}

const applyRadius = (value: number): void => {
  const limit = editingVector.value
    ? editor.selectedPointsRadiusLimit
    : cornerLimit.value
  const next = clampValue(value, 0, Math.min(10, limit))
  if (editingVector.value) editor.setSelectedPointsRadius(next)
  else editor.setCornerRadius(next)
}

const setRadiusFromField = (event: Event): void => {
  if (!canEditRadius.value) return
  commitNumber(event, applyRadius)
}

const onRadiusKeydown = (event: KeyboardEvent): void => {
  if (!canEditRadius.value) return
  onNumberFieldKeydown(event, {
    step: 1,
    min: 0,
    max: Math.min(10, cornerLimit.value),
    revert: radiusFieldValue,
    apply: applyRadius,
  })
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
  commitNumber(event, (value) =>
    editor.setCornerRadiusAt(index, clampValue(value, 0, Math.min(10, cornerLimit.value))),
  )
}

const onCornerKeydown = (index: number, event: KeyboardEvent): void => {
  if (!canEditRadius.value) return
  onNumberFieldKeydown(event, {
    step: 1,
    min: 0,
    max: Math.min(10, cornerLimit.value),
    revert: () => cornerValue(index),
    apply: (value) =>
      editor.setCornerRadiusAt(index, clampValue(value, 0, Math.min(10, cornerLimit.value))),
  })
}

/** Normal mode: the selection bounds' top-left (the whole box moves together). */
const positionValue = (axis: 'x' | 'y'): string => {
  const bounds = editor.selectionBounds
  return bounds ? String(Number(bounds[axis].toFixed(1))) : ''
}

/** "0" without a selection; a painted field never reads blank while selected. */
const positionPlaceholder = (_axis: 'x' | 'y'): string | undefined =>
  hasSelection.value ? undefined : '0'

const setPositionFromField = (axis: 'x' | 'y', event: Event): void => {
  if (!hasSelection.value) return
  commitNumber(event, (value) => editor.setSelectionBox({ [axis]: value }))
}

const onPositionKeydown = (axis: 'x' | 'y', event: KeyboardEvent): void => {
  if (!hasSelection.value) return
  onNumberFieldKeydown(event, {
    step: 0.5,
    revert: () => positionValue(axis),
    apply: (value) => editor.setSelectionBox({ [axis]: value }),
  })
}

/** Point editing: the picked vertex's absolute position and corner radius. */
const vertexPoint = (axis: 'x' | 'y'): string => {
  if (!editor.selectedPoints.length) return '0'

  const value = editor.selectedPointPosition[axis]
  return value === undefined ? '' : String(Number(value.toFixed(2)))
}

/** "—" while the picked points differ; never a sentence in the disabled field. */
const vertexPointPlaceholder = (axis: 'x' | 'y'): string | undefined => {
  if (!editor.selectedPoints.length) return undefined
  return editor.selectedPointPosition[axis] === undefined ? '—' : undefined
}

const setVertexPoint = (axis: 'x' | 'y', event: Event): void => {
  if (!editor.selectedPoints.length) return
  commitNumber(event, (value) => editor.setSelectedPointsPosition(axis, value))
}

const onVertexKeydown = (axis: 'x' | 'y', event: KeyboardEvent): void => {
  if (!editor.selectedPoints.length) return
  onNumberFieldKeydown(event, {
    step: 0.5,
    revert: () => vertexPoint(axis),
    apply: (value) => editor.setSelectedPointsPosition(axis, value),
  })
}

/** One labelled toggle: the current mode is the button's own label. */
const pointsSmoothLabel = computed(() => {
  if (editor.selectedPointsSmoothMixed) return 'Mixed'
  return editor.selectedPointsSmooth ? 'Smooth' : 'Corner'
})

const togglePointsSmooth = (): void => {
  editor.togglePointsSmooth()
}

const removePoints = (): void => {
  editor.deleteSelectedPoints()
}

const toggleCorners = () => {
  editor.setCornerFieldsVisible(!cornerFieldsVisible.value)
}

const appearanceDirty = computed<boolean>(
  () =>
    hasSelection.value &&
    (!opacityAtBaseline.value ||
      (canEditRadius.value && !cornerAtBaseline.value)),
)

const resetAppearance = (): void => {
  if (hasSelection.value && !opacityAtBaseline.value) {
    editor.setSelectionOpacity(1)
  }
  if (canEditRadius.value && !cornerAtBaseline.value) {
    editor.resetRadii()
  }
}

const ALIGN_ACTIONS = [
  { mode: 'left', label: 'Align left', icon: 'AlignStartVertical' },
  { mode: 'center-x', label: 'Align horizontal centers', icon: 'AlignCenterVertical' },
  { mode: 'right', label: 'Align right', icon: 'AlignEndVertical' },
  { mode: 'top', label: 'Align top', icon: 'AlignStartHorizontal' },
  { mode: 'center-y', label: 'Align vertical centers', icon: 'AlignCenterHorizontal' },
  { mode: 'bottom', label: 'Align bottom', icon: 'AlignEndHorizontal' },
] as const

const canTransform = computed(() => selectedIds.value.length > 0)
const canAlign = computed(() => selectedIds.value.length >= 2)
const canDistribute = computed(() => selectedIds.value.length >= 3)

const DISTRIBUTE_ACTIONS = [
  { axis: 'x', label: 'Distribute horizontally', icon: 'BetweenVerticalStart' },
  { axis: 'y', label: 'Distribute vertically', icon: 'BetweenHorizontalStart' },
] as const

const distributeSelection = (axis: 'x' | 'y'): void => {
  editor.distributeSelection(axis)
}

const rotateSelection = (degrees: number): void => {
  editor.rotateSelection(degrees)
}

const flipSelection = (axis: 'horizontal' | 'vertical'): void => {
  editor.flipSelection(axis)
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

/**
 * Dirty compares the live document against the state the editor opened with,
 * so save/navigation can ask before discarding work. The baseline is recaptured
 * after a successful save (markClean) instead of remounting the page.
 */
type DirtyBaseline = {
  signature: string
  name: string
  aliases: string
  libraryId: LibraryId
  categoryId: CustomCategoryId | null
  paint: IconPaint
  fillEnabled: boolean
  fillVisible: boolean
  strokeEnabled: boolean
  strokeVisible: boolean
  fillColor: string
  strokeColor: string
  fillOpacity: number
  strokeOpacity: number
  strokeWidth: number
}

const nodesSignature = (): string => JSON.stringify(nodes.value)
const dirtyBaseline = ref<DirtyBaseline | null>(null)

/**
 * Panel buttons (element rows, point tools, save actions) would otherwise keep
 * the focus, and the canvas only handles its shortcuts while it owns the
 * keyboard. Pointer activation hands the keyboard back; Enter/Space on a
 * focused button keeps its focus for assistive tech.
 */
const returnKeyboardToCanvas = (event: Event): void => {
  const button = (event.target as HTMLElement | null)?.closest('button')
  if (button && !(button as HTMLButtonElement).disabled) button.blur()
}

const dirty = computed(() => {
  const baseline = dirtyBaseline.value
  if (!baseline) return false
  return (
    name.value.trim() !== baseline.name ||
    aliasesKey.value !== baseline.aliases ||
    libraryId.value !== baseline.libraryId ||
    (categoryId.value ?? null) !== baseline.categoryId ||
    paint.value !== baseline.paint ||
    fillEnabled.value !== baseline.fillEnabled ||
    fillVisible.value !== baseline.fillVisible ||
    strokeEnabled.value !== baseline.strokeEnabled ||
    strokeVisible.value !== baseline.strokeVisible ||
    fillColor.value !== baseline.fillColor ||
    strokeColor.value !== baseline.strokeColor ||
    Math.abs(fillOpacity.value - baseline.fillOpacity) > 1e-6 ||
    Math.abs(strokeOpacity.value - baseline.strokeOpacity) > 1e-6 ||
    Math.abs(strokeWidth.value - baseline.strokeWidth) > 1e-6 ||
    nodesSignature() !== baseline.signature
  )
})

const recaptureBaseline = (): void => {
  dirtyBaseline.value = {
    signature: nodesSignature(),
    name: name.value.trim(),
    aliases: aliasesKey.value,
    libraryId: libraryId.value,
    categoryId: categoryId.value ?? null,
    paint: paint.value,
    fillEnabled: fillEnabled.value,
    fillVisible: fillVisible.value,
    strokeEnabled: strokeEnabled.value,
    strokeVisible: strokeVisible.value,
    fillColor: fillColor.value,
    strokeColor: strokeColor.value,
    fillOpacity: fillOpacity.value,
    strokeOpacity: strokeOpacity.value,
    strokeWidth: strokeWidth.value,
  }
}

const markClean = (): void => {
  recaptureBaseline()
  editor.captureBaseline()
}

defineExpose({ markClean })

watch(dirty, (value) => emit('update:dirty', value), { immediate: true })

const onBeforeUnload = (event: BeforeUnloadEvent): void => {
  if (!dirty.value) return
  event.preventDefault()
  event.returnValue = ''
}

watch(
  dirty,
  (value) => {
    if (value) window.addEventListener('beforeunload', onBeforeUnload)
    else window.removeEventListener('beforeunload', onBeforeUnload)
  },
  { immediate: true },
)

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

/** A valid name is enough to submit: the host reports an empty drawing. */
const canSave = computed(
  () => Boolean(name.value.trim()) && !nameError.value,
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

const exportOpen = ref(false)

const save = () => {
  if (!canSave.value) return
  emit('save', {
    name: name.value.trim(),
    libraryId: libraryId.value,
    categoryId: categoryId.value,
    nodes: nodes.value,
    aliases: parsedAliases.value,
    paint: editor.paint,
    fillEnabled: editor.fillEnabled,
    fillVisible: editor.fillVisible,
    strokeEnabled: editor.strokeEnabled,
    strokeVisible: editor.strokeVisible,
    fillColor: editor.fillColor,
    strokeColor: editor.strokeColor,
    fillOpacity: editor.fillOpacity,
    strokeOpacity: editor.strokeOpacity,
    strokeWidth: editor.strokeWidth,
  })
}

const cancel = () => emit('cancel')

const onKeydown = (event: KeyboardEvent) => {
  if (exportOpen.value) return
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    save()
    return
  }
  const target = event.target instanceof Element ? event.target : null
  if (target?.matches('input, textarea, select, [contenteditable="true"]')) {
    return
  }
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    save()
    return
  }
  if (event.key === 'Escape') {
    if (exportOpen.value) return
    if (editingVector.value) {
      event.preventDefault()
      editor.exitVectorEdit()
      return
    }
    if (selectedIds.value.length) {
      event.preventDefault()
      editor.select(null)
      return
    }
    if (editor.tool !== 'select') {
      event.preventDefault()
      editor.setTool('select')
    }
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

  const migrated = resolveIconWithChannels(
    {
      paint: props.paint,
      fillEnabled: props.initialFillEnabled,
      fillVisible: props.initialFillVisible,
      strokeEnabled: props.initialStrokeEnabled,
      strokeVisible: props.initialStrokeVisible,
    },
    props.initialNodes,
  )
  editor.load(nodesToElements(migrated.nodes), props.paint, {
    fillEnabled: migrated.channels.fillEnabled,
    fillVisible: migrated.channels.fillVisible,
    strokeEnabled: migrated.channels.strokeEnabled,
    strokeVisible: migrated.channels.strokeVisible,
  })
  editor.fillColor = props.initialFillColor ?? settings.color
  editor.strokeColor = props.initialStrokeColor ?? settings.color
  editor.fillOpacity = props.initialFillOpacity ?? 1
  editor.strokeOpacity = props.initialStrokeOpacity ?? 1
  editor.strokeWidth = props.initialStrokeWidth ?? settings.strokeWidth
  editor.setTool('select')
  editor.captureBaseline()
  // The page is clean until the user changes name, place or geometry.
  recaptureBaseline()

  nextTick(() => {
    window.addEventListener('keydown', onKeydown)
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <section
    class="icon-editor-page"
    aria-label="Icon editor"
    @pointerup="returnKeyboardToCanvas"
  >
    <aside class="editor-column editor-properties" aria-label="Icon style">
      <div ref="propertiesViewport" class="editor-column__scroll scroll-viewport">
        <div v-if="!editingVector" class="panel-section">
          <div class="field-head">
            <span class="section-title">Position</span>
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

          <div class="align-row" role="group" aria-label="Align selection">
            <button
              v-for="action in ALIGN_ACTIONS.slice(0, 3)"
              :key="action.mode"
              type="button"
              class="icon-button"
              :disabled="!canAlign"
              :title="action.label"
              :aria-label="action.label"
              @click="editor.alignSelection(action.mode)"
            >
              <UiIcon :name="action.icon" :size="16" :stroke-width="2" />
            </button>
            <button
              v-for="action in ALIGN_ACTIONS.slice(3)"
              :key="action.mode"
              type="button"
              class="icon-button"
              :disabled="!canAlign"
              :title="action.label"
              :aria-label="action.label"
              @click="editor.alignSelection(action.mode)"
            >
              <UiIcon :name="action.icon" :size="16" :stroke-width="2" />
            </button>
            <button
              v-for="action in DISTRIBUTE_ACTIONS"
              :key="action.axis"
              type="button"
              class="icon-button"
              :disabled="!canDistribute"
              :title="action.label"
              :aria-label="action.label"
              @click="distributeSelection(action.axis)"
            >
              <UiIcon :name="action.icon" :size="16" :stroke-width="2" />
            </button>
          </div>

          <div class="size-row">
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <div class="field-leading">
                <span class="input-prefix" aria-hidden="true">X</span>
              </div>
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
                @focus="beginNumberEdit"
                @input="setPositionFromField('x', $event)"
                @blur="endNumberEdit($event, () => positionValue('x'))"
                @keydown="onPositionKeydown('x', $event)"
              />
            </label>
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <div class="field-leading">
                <span class="input-prefix" aria-hidden="true">Y</span>
              </div>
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
                @focus="beginNumberEdit"
                @input="setPositionFromField('y', $event)"
                @blur="endNumberEdit($event, () => positionValue('y'))"
                @keydown="onPositionKeydown('y', $event)"
              />
            </label>
          </div>

          <div class="transform-row" role="group" aria-label="Transform selection">
            <button
              type="button"
              class="icon-button"
              :disabled="!canTransform"
              title="Rotate 90° counterclockwise"
              aria-label="Rotate 90° counterclockwise"
              @click="rotateSelection(-90)"
            >
              <UiIcon name="RotateCcw" :size="16" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="icon-button"
              :disabled="!canTransform"
              title="Rotate 90° clockwise"
              aria-label="Rotate 90° clockwise"
              @click="rotateSelection(90)"
            >
              <UiIcon name="RotateCw" :size="16" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="icon-button"
              :disabled="!canTransform"
              title="Flip horizontal"
              aria-label="Flip horizontal"
              @click="flipSelection('horizontal')"
            >
              <UiIcon name="FlipHorizontal" :size="16" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="icon-button"
              :disabled="!canTransform"
              title="Flip vertical"
              aria-label="Flip vertical"
              @click="flipSelection('vertical')"
            >
              <UiIcon name="FlipVertical" :size="16" :stroke-width="2" />
            </button>
            <button
              type="button"
              class="icon-button"
              :disabled="!elements.length"
              title="Center artwork in the 24 × 24 artboard"
              aria-label="Center artwork in the artboard"
              @click="centerSelection"
            >
              <UiIcon name="Crosshair" :size="16" :stroke-width="2" />
            </button>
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
              <div class="field-leading">
                <span class="input-prefix" aria-hidden="true">X</span>
              </div>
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
                @focus="beginNumberEdit"
                @input="setVertexPoint('x', $event)"
                @blur="endNumberEdit($event, () => vertexPoint('x'))"
                @keydown="onVertexKeydown('x', $event)"
              />
            </label>
            <label
              class="input-box"
              :class="{ 'is-disabled': !editor.selectedPoints.length }"
            >
              <div class="field-leading">
                <span class="input-prefix" aria-hidden="true">Y</span>
              </div>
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
                @focus="beginNumberEdit"
                @input="setVertexPoint('y', $event)"
                @blur="endNumberEdit($event, () => vertexPoint('y'))"
                @keydown="onVertexKeydown('y', $event)"
              />
            </label>
          </div>

          <div class="point-actions">
            <button
              type="button"
              class="point-action"
              :disabled="!editor.selectedPoints.length"
              :aria-pressed="editor.selectedPointsSmooth"
              :title="`Toggle point type (${pointsSmoothLabel})`"
              @click="togglePointsSmooth"
            >
              <UiIcon
                :name="editor.selectedPointsSmooth ? 'Spline' : 'CornerDownRight'"
                :size="14"
                :stroke-width="2"
              />
              <span>{{ pointsSmoothLabel }}</span>
            </button>
            <button
              type="button"
              class="point-action"
              :disabled="!editor.selectedPoints.length"
              title="Delete selected point"
              @click="removePoints"
            >
              <UiIcon name="Trash" :size="14" :stroke-width="2" />
              <span>Delete point</span>
            </button>
            <button
              type="button"
              class="point-action"
              :disabled="!hasPathSelection"
              title="Close or open the selected path"
              @click="editor.toggleSelectedPathClosed()"
            >
              <UiIcon name="Circle" :size="14" :stroke-width="2" />
              <span>{{ closePathLabel }}</span>
            </button>
            <button
              type="button"
              class="point-action"
              :disabled="!canSimplifyPaths"
              title="Remove redundant points and smooth the path"
              @click="simplifySelection"
            >
              <UiIcon name="Minimize2" :size="14" :stroke-width="2" />
              <span>Simplify</span>
            </button>
          </div>
        </div>

        <div class="panel-section">
          <div class="field-head">
            <span class="section-title">Layout</span>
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
              <div class="field-leading">
                <span class="input-prefix" aria-hidden="true">W</span>
              </div>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                min="0.5"
                step="0.5"
                :disabled="!hasSelection"
                :value="sizeFieldValue('width')"
                :placeholder="sizePlaceholder('width')"
                title="Width"
                aria-label="Width"
                @focus="beginNumberEdit"
                @input="setSizeField('width', $event)"
                @blur="endNumberEdit($event, () => sizeFieldValue('width'))"
                @keydown="onSizeKeydown('width', $event)"
              />
            </label>
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <div class="field-leading">
                <span class="input-prefix" aria-hidden="true">H</span>
              </div>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                min="0.5"
                step="0.5"
                :disabled="!hasSelection"
                :value="sizeFieldValue('height')"
                :placeholder="sizePlaceholder('height')"
                title="Height"
                aria-label="Height"
                @focus="beginNumberEdit"
                @input="setSizeField('height', $event)"
                @blur="endNumberEdit($event, () => sizeFieldValue('height'))"
                @keydown="onSizeKeydown('height', $event)"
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

        <div class="panel-section">
          <div class="field-head">
            <span class="section-title">Appearance</span>
            <button
              type="button"
              class="field-reset"
              title="Reset opacity and corner radius to their original values"
              v-if="appearanceDirty"
              @click="resetAppearance"
            >
              Reset
            </button>
          </div>

          <div class="appearance-grid with-toggle">
            <label class="input-box" :class="{ 'is-disabled': !hasSelection }">
              <div class="field-leading">
                <svg
                  class="control-mark opacity-mark"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                >
                  <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" />
                  <circle class="opacity-dot" cx="5.6" cy="7.6" r="0.85" />
                  <circle class="opacity-dot" cx="8.2" cy="7.6" r="0.85" />
                  <circle class="opacity-dot" cx="5.6" cy="10.2" r="0.85" />
                  <circle class="opacity-dot" cx="8.2" cy="10.2" r="0.85" />
                </svg>
              </div>
              <input
                class="field-number"
                type="text"
                inputmode="decimal" autocomplete="off"
                :min="OPACITY_MIN"
                :max="OPACITY_MAX"
                :step="OPACITY_STEP"
                :disabled="!hasSelection"
                :value="opacityFieldValue()"
                placeholder="100"
                :class="{ 'is-mixed': opacityMixed }"
                title="Opacity"
                aria-label="Opacity"
                @focus="beginNumberEdit"
                @input="setOpacityFromField"
                @blur="endNumberEdit($event, opacityFieldValue)"
                @keydown="onOpacityKeydown"
              />
              <span class="field-trailing">%</span>
            </label>

            <label
              class="input-box"
              :class="{ 'is-disabled': !canEditRadius }"
              :title="cornerHint"
            >
              <div class="field-leading">
                <UiIcon
                  name="Scan"
                  :size="16"
                  :stroke-width="2"
                  class="control-mark corner-mark"
                />
              </div>
              <input
                class="field-number"
                :class="{ 'is-mixed': canEditRadius && cornerMixed }"
                type="text"
                inputmode="decimal" autocomplete="off"
                min="0"
                :max="10"
                step="1"
                :disabled="!canEditRadius"
                :placeholder="
                  canEditRadius && cornerMixed ? '—' : '0'
                "
                :value="radiusFieldValue()"
                title="Corner radius"
                :aria-label="
                  cornerMixed ? 'Corner radius (mixed)' : 'Corner radius'
                "
                @focus="beginNumberEdit"
                @input="setRadiusFromField"
                @blur="endNumberEdit($event, radiusFieldValue)"
                @keydown="onRadiusKeydown"
              />
            </label>

            <button
              type="button"
              class="corner-toggle"
              :class="{ 'is-active': cornerFieldsVisible && selectionIsRect }"
              :aria-pressed="cornerFieldsVisible && selectionIsRect"
              :disabled="!selectionIsRect"
              :title="
                cornerFieldsVisible && selectionIsRect
                  ? 'Uniform corners'
                  : 'Individual corners'
              "
              aria-label="Toggle per-corner radius fields"
              @click="toggleCorners"
            >
              <UiIcon
                :name="cornerFieldsVisible && selectionIsRect ? 'Square' : 'Scan'"
                :size="16"
                :stroke-width="2"
              />
            </button>

            <div
              v-if="selectionIsRect && cornerFieldsVisible"
              class="corner-grid"
            >
              <label
                v-for="corner in CORNERS"
                :key="corner.index"
                class="input-box corner-field"
              >
                <div class="field-leading">
                  <UiIcon
                    :name="corner.icon"
                    :size="16"
                    :stroke-width="2"
                    class="control-mark"
                  />
                </div>
                <input
                  class="field-number"
                  type="text"
                  inputmode="decimal" autocomplete="off"
                  min="0"
                  :max="10"
                  step="1"
                  :value="cornerValue(corner.index)"
                  :title="`${corner.label} corner`"
                  :aria-label="`${corner.label} corner radius`"
                  @focus="beginNumberEdit"
                  @input="setCornerFromField(corner.index, $event)"
                  @blur="endNumberEdit($event, () => cornerValue(corner.index))"
                  @keydown="onCornerKeydown(corner.index, $event)"
                />
              </label>
            </div>
          </div>
        </div>

        <div class="panel-section">
          <div class="field-head">
            <span class="section-title">Fill</span>
            <div class="channel-actions">
              <button
                type="button"
                class="channel-action"
                :class="{ 'is-off': !fillVisible }"
                :title="fillVisible ? 'Hide fill' : 'Show fill'"
                :aria-label="fillVisible ? 'Hide fill' : 'Show fill'"
                :aria-pressed="fillVisible"
                @click="toggleFillVisibility"
              >
                <UiIcon
                  :name="fillVisible ? 'Eye' : 'EyeOff'"
                  :size="14"
                  :stroke-width="2"
                />
              </button>
              <button
                type="button"
                class="channel-action"
                :class="{ 'is-off': !fillEnabled }"
                :title="fillEnabled ? 'Delete fill' : 'Add fill'"
                :aria-label="fillEnabled ? 'Delete fill' : 'Add fill'"
                @click="fillEnabled ? removeFillChannel() : addFillChannel()"
              >
                <UiIcon
                  :name="fillEnabled ? 'Trash2' : 'Plus'"
                  :size="14"
                  :stroke-width="2"
                />
              </button>
              <button
                type="button"
                class="field-reset"
                title="Reset fill to the icon's original value"
                v-if="fillChanged"
                @click="resetFill"
              >
                Reset
              </button>
            </div>
          </div>

          <div v-if="!fillEnabled" class="channel-empty">
            <button
              type="button"
              class="channel-add"
              title="Add a fill channel"
              @click="addFillChannel"
            >
              <UiIcon name="Plus" :size="14" :stroke-width="2" />
              <span>Add fill</span>
            </button>
          </div>

          <div
            v-if="fillEnabled"
            ref="fillField"
            class="input-box paint-combo"
            :class="{ 'is-hidden-channel': !fillVisible }"
          >
            <div class="field-leading">
              <button
                type="button"
                class="color-swatch swatch-custom"
                :class="{ 'is-open': fillPickerOpen }"
                title="Fill color"
                aria-label="Fill color"
                aria-haspopup="dialog"
                :aria-expanded="fillPickerOpen"
                @click="toggleFillPicker"
              >
                <span
                  class="color-swatch__fill"
                  :style="{ backgroundColor: fillColor }"
                />
              </button>
            </div>
            <input
              :value="fillHexDraft"
              type="text"
              class="color-hex"
              spellcheck="false"
              maxlength="7"
              placeholder="#1B1A16"
              title="Fill color"
              aria-label="Fill color"
              @focus="selectAllText"
              @input="onFillHexInput"
              @blur="commitFillHex"
              @keydown.enter.prevent="commitFillHex"
            />
            <span class="paint-divider" aria-hidden="true" />
            <input
              class="field-number paint-opacity"
              type="text"
              inputmode="decimal" autocomplete="off"
              :value="fillOpacityFieldValue()"
              title="Fill opacity"
              aria-label="Fill opacity"
              @focus="beginNumberEdit"
              @input="setFillOpacityFromField"
              @blur="endNumberEdit($event, fillOpacityFieldValue)"
              @keydown="onFillOpacityKeydown"
            />
            <span class="field-trailing">%</span>
          </div>

          <ColorPicker
            v-if="fillPickerOpen"
            :model-value="fillColor"
            :anchor="fillField"
            @update:model-value="applyFillPickerColor"
            @close="closeFillPicker"
          />

          <div v-if="hasPathSelection" class="detail-row">
            <span class="detail-label">Fill rule</span>
            <div class="segmented" role="group" aria-label="Fill rule">
              <button
                type="button"
                class="segment"
                :class="{ 'is-active': editor.selectionFillRule === 'nonzero' }"
                :aria-pressed="editor.selectionFillRule === 'nonzero'"
                title="Non-zero fill rule"
                @click="editor.setSelectionFillRule('nonzero')"
              >
                Nonzero
              </button>
              <button
                type="button"
                class="segment"
                :class="{ 'is-active': editor.selectionFillRule === 'evenodd' }"
                :aria-pressed="editor.selectionFillRule === 'evenodd'"
                title="Even-odd fill rule"
                @click="editor.setSelectionFillRule('evenodd')"
              >
                Evenodd
              </button>
            </div>
          </div>
        </div>

        <div class="panel-section">
          <div class="field-head">
            <span class="section-title">Stroke</span>
            <div class="channel-actions">
              <button
                type="button"
                class="channel-action"
                :class="{ 'is-off': !strokeVisible }"
                :title="strokeVisible ? 'Hide stroke' : 'Show stroke'"
                :aria-label="strokeVisible ? 'Hide stroke' : 'Show stroke'"
                :aria-pressed="strokeVisible"
                @click="toggleStrokeVisibility"
              >
                <UiIcon
                  :name="strokeVisible ? 'Eye' : 'EyeOff'"
                  :size="14"
                  :stroke-width="2"
                />
              </button>
              <button
                type="button"
                class="channel-action"
                :class="{ 'is-off': !strokeEnabled }"
                :title="strokeEnabled ? 'Delete stroke' : 'Add stroke'"
                :aria-label="strokeEnabled ? 'Delete stroke' : 'Add stroke'"
                @click="strokeEnabled ? removeStrokeChannel() : addStrokeChannel()"
              >
                <UiIcon
                  :name="strokeEnabled ? 'Trash2' : 'Plus'"
                  :size="14"
                  :stroke-width="2"
                />
              </button>
              <button
                type="button"
                class="field-reset"
                title="Reset stroke to the icon's original value"
                v-if="strokeChanged"
                @click="resetStroke"
              >
                Reset
              </button>
            </div>
          </div>

          <div v-if="!strokeEnabled" class="channel-empty">
            <button
              type="button"
              class="channel-add"
              title="Add a stroke channel"
              @click="addStrokeChannel"
            >
              <UiIcon name="Plus" :size="14" :stroke-width="2" />
              <span>Add stroke</span>
            </button>
          </div>

          <div
            v-if="strokeEnabled"
            ref="strokeFieldEl"
            class="input-box paint-combo"
            :class="{ 'is-hidden-channel': !strokeVisible }"
          >
            <div class="field-leading">
              <button
                type="button"
                class="color-swatch swatch-custom"
                :class="{ 'is-open': strokePickerOpen }"
                title="Stroke color"
                aria-label="Stroke color"
                aria-haspopup="dialog"
                :aria-expanded="strokePickerOpen"
                @click="toggleStrokePicker"
              >
                <span
                  class="color-swatch__fill"
                  :style="{ backgroundColor: strokeColor }"
                />
              </button>
            </div>
            <input
              :value="strokeHexDraft"
              type="text"
              class="color-hex"
              spellcheck="false"
              maxlength="7"
              placeholder="#1B1A16"
              title="Stroke color"
              aria-label="Stroke color"
              @focus="selectAllText"
              @input="onStrokeHexInput"
              @blur="commitStrokeHex"
              @keydown.enter.prevent="commitStrokeHex"
            />
            <span class="paint-divider" aria-hidden="true" />
            <input
              class="field-number paint-opacity"
              type="text"
              inputmode="decimal" autocomplete="off"
              :value="strokeOpacityFieldValue()"
              title="Stroke opacity"
              aria-label="Stroke opacity"
              @focus="beginNumberEdit"
              @input="setStrokeOpacityFromField"
              @blur="endNumberEdit($event, strokeOpacityFieldValue)"
              @keydown="onStrokeOpacityKeydown"
            />
            <span class="field-trailing">%</span>
          </div>
          <ColorPicker
            v-if="strokePickerOpen"
            :model-value="strokeColor"
            :anchor="strokeFieldEl"
            @update:model-value="applyStrokePickerColor"
            @close="closeStrokePicker"
          />

          <template v-if="strokeEnabled">
          <label class="input-box" :class="{ 'is-disabled': !canEditStroke }">
            <div class="field-leading">
              <svg
                class="control-mark stroke-mark"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <path d="M3 4.5h10" stroke-width="2" />
                <path d="M3 8h10" stroke-width="2" />
                <path d="M3 11.5h10" stroke-width="2" />
              </svg>
            </div>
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
              @focus="beginNumberEdit"
              @input="setStrokeFromField"
              @blur="endNumberEdit($event, strokeFieldValue)"
              @keydown="onStrokeKeydown"
            />
          </label>

          <div class="stroke-details">
            <div class="detail-row">
              <span class="detail-label">Cap</span>
              <div class="segmented" role="group" aria-label="Stroke cap">
                <button
                  v-for="cap in STROKE_CAPS"
                  :key="cap"
                  type="button"
                  class="segment"
                  :class="{
                    'is-active': editor.selectionStrokeCap === cap,
                    'is-mixed': editor.selectionStrokeCap === 'mixed',
                  }"
                  :disabled="!canEditStrokeStyle"
                  :aria-pressed="editor.selectionStrokeCap === cap"
                  :title="`Stroke cap: ${cap}`"
                  @click="editor.setSelectionStrokeLinecap(cap)"
                >
                  {{ cap === 'butt' ? 'Flat' : cap === 'round' ? 'Round' : 'Square' }}
                </button>
              </div>
            </div>
            <div class="detail-row">
              <span class="detail-label">Join</span>
              <div class="segmented" role="group" aria-label="Stroke join">
                <button
                  v-for="join in STROKE_JOINS"
                  :key="join"
                  type="button"
                  class="segment"
                  :class="{ 'is-active': editor.selectionStrokeJoin === join }"
                  :disabled="!canEditStrokeStyle"
                  :aria-pressed="editor.selectionStrokeJoin === join"
                  :title="`Stroke join: ${join}`"
                  @click="editor.setSelectionStrokeLinejoin(join)"
                >
                  {{ join === 'miter' ? 'Miter' : join === 'round' ? 'Round' : 'Bevel' }}
                </button>
              </div>
            </div>
            <div class="detail-row">
              <span class="detail-label">Dash</span>
              <label
                class="input-box dash-field"
                :class="{ 'is-disabled': !canEditStrokeStyle }"
              >
                <input
                  class="field-number"
                  type="text"
                  inputmode="decimal" autocomplete="off"
                  :disabled="!canEditStrokeStyle"
                  :value="dashDraft"
                  :placeholder="
                    editor.selectionStrokeDasharray === 'mixed' ? '—' : 'e.g. 4 2'
                  "
                  title="Dash pattern (space or comma separated)"
                  aria-label="Dash pattern"
                  @input="onDashInput"
                  @focus="dashEditing = true"
                  @blur="commitDash"
                  @keydown.enter.prevent="blurDashTarget"
                />
              </label>
            </div>
          </div>
          </template>
        </div>

        <ElementList v-if="!editingVector" />
      </div>
      <OverlayScrollbar :target="propertiesViewport" />
    </aside>

    <section class="editor-stage" aria-label="Canvas">
      <div class="editor-stage__scroll">
        <div class="stage-stack">
          <div class="canvas-slot">
            <EditCanvas @request-close="cancel" />
          </div>
          <EditToolbar />
          <div class="size-preview" aria-label="Size preview">
            <span class="size-preview__label">Preview</span>
            <div
              v-for="size in PREVIEW_SIZES"
              :key="size"
              class="size-preview__item"
              :title="`${size} × ${size}`"
            >
              <IconGlyph
                :nodes="nodes"
                :size="size"
                :paint="editor.paint"
                :stroke-width="editor.strokeWidth"
                :fill-color="editor.fillColor"
                :stroke-color="editor.strokeColor"
                :fill-opacity="editor.fillOpacity"
                :stroke-opacity="editor.strokeOpacity"
                :fill-enabled="editor.fillEnabled"
                :fill-visible="editor.fillVisible"
                :stroke-enabled="editor.strokeEnabled"
                :stroke-visible="editor.strokeVisible"
              />
              <span class="size-preview__px">{{ size }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <aside class="editor-column editor-save" aria-label="Save">
      <form class="save-form" @submit.prevent="save">
        <div ref="formViewport" class="editor-column__scroll scroll-viewport">
          <p
            v-if="props.saveError"
            class="field-error save-error"
            role="alert"
          >
            {{ props.saveError }}
          </p>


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

            <label class="field">
              <span class="field-label">Aliases</span>
              <input
                v-model="aliasesText"
                type="text"
                class="field-input"
                spellcheck="false"
                autocomplete="off"
                placeholder="Comma-separated, e.g. trash, bin"
              />
              <p class="field-hint">Search also matches these names.</p>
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
        <div class="editor-save__footer">
          <button
            type="button"
            class="export-button"
            @click="exportOpen = true"
          >
            <UiIcon name="Download" :size="16" :stroke-width="2" />
            <span>Export</span>
          </button>
        </div>
      </form>
      <OverlayScrollbar :target="formViewport" />
    </aside>

    <ExportDialog
      :open="exportOpen"
      :name="name.trim() || props.initialName"
      :svg="editor.svgCode"
      @close="exportOpen = false"
    />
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
  width: 20px;
  height: 20px;
  place-items: center;
  border-radius: 4px;
}

.field-leading > svg {
  width: 16px;
  height: 16px;
}

/* The opacity "%" suffix mirrors the muted leading marks. */
.field-trailing {
  flex: 0 0 auto;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  line-height: 20px;
}

.input-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  /* 7px padding + 1px border on each side, like the other fields. */
  padding: 0 7px;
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
  font-size: 14px;
  line-height: 20px;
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

/* The opacity mark is a quiet dotted tile, like the reference inspector. */
.opacity-mark .opacity-dot {
  fill: var(--muted);
  stroke: none;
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
.point-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

/* Point type and deletion share the corner-toggle footprint. */
.point-action {
  display: inline-flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

.point-action:hover:not(:disabled) {
  border-color: var(--line-strong);
  background: var(--hover-fill);
}

.point-action:disabled {
  color: var(--muted);
  cursor: default;
  opacity: 0.4;
}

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

/* Opacity, corner radius and the split-corners toggle share one row; the
   four corner fields sit under the two fields, aligned to their columns. */
.appearance-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.appearance-grid.with-toggle {
  grid-template-columns: repeat(2, minmax(0, 1fr)) 36px;
}

.corner-grid {
  display: grid;
  grid-column: 1 / 3;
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

.corner-toggle.is-active {
  border-color: var(--ink);
  background: var(--hover-fill);
  color: var(--ink);
}

.corner-toggle:disabled,
.corner-toggle:disabled:hover {
  border-color: var(--line);
  background: var(--paper-card);
  color: var(--muted);
  cursor: default;
  opacity: 0.4;
}

/* The viewport owns the gutter: 24px on the top and left only. Its gap is
   zero because the warnings and the footer space themselves with margins. */
.editor-save .editor-column__scroll {
  gap: 0;
  padding: 24px 24px 0;
}

/* Export stays glued to the bottom of the column like Upload on the library. */
.editor-save__footer {
  flex: 0 0 auto;
  padding: 0 24px 24px;
}

.export-button {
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

.export-button:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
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
  overflow: hidden;
}

/* The stage's 24px frame; the canvas and toolbar stay top-aligned and never
   stretch to fill a tall window. */
.stage-stack {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  width: 100%;
  min-height: 0;
  padding: 24px 24px 0;
  container-type: size;
}

/* canvas-slot hugs the editing area itself: a square as large as the stage
   allows, top-aligned, with the toolbar right underneath it. */
.canvas-slot {
  flex: 0 0 auto;
  align-self: center;
  width: min(100cqw, max(0px, calc(100cqh - 16px - 56px)));
  aspect-ratio: 1;
  min-width: 0;
  min-height: 0;
}

.canvas-slot :deep(.edit-canvas) {
  width: 100%;
  height: 100%;
  aspect-ratio: 1;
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
  padding: 0 7px;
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

/* Inspector sections mirror the reference: a bold title, then quiet rows. */
.panel-section {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
}

.section-title {
  display: block;
  min-height: 16px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 400;
  line-height: 16px;
}

.align-row,
.transform-row {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 2px;
}

/* Eight align + distribute buttons share one row: tighter cells keep the
   whole set inside the sidebar without wrapping. */
.align-row,
.transform-row {
  gap: 0;
}

.align-row .icon-button,
.transform-row .icon-button {
  flex: 1 1 0;
  width: 32px;
  min-width: 0;
  height: 32px;
}

.transform-row {
  justify-content: flex-start;
}

.transform-row .icon-button {
  flex: 0 0 32px;
}

.icon-button {
  display: grid;
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.icon-button:hover:not(:disabled) {
  background: var(--hover-fill);
}

.icon-button:disabled {
  color: var(--muted);
  cursor: default;
  opacity: 0.4;
}

/* Fill and stroke share one rounded well: swatch, hex, divider, opacity. */
.paint-combo {
  gap: 8px;
  padding-right: 7px;
}

.paint-combo .color-hex {
  flex: 1;
}

.paint-divider {
  flex: 0 0 auto;
  width: 1px;
  height: 12px;
  background: var(--line);
}

/* The number column hugs "100" (the widest value), so the divider and "%"
   stay put while the digits change. */
.paint-opacity {
  flex: 0 0 auto;
  width: 24px;
  min-width: 24px;
  text-align: right;
  field-sizing: content;
}

.paint-combo .field-trailing {
  margin-left: -6px;
}

/* Paint channel controls: eye (visibility), trash/plus (delete/add). */
.channel-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.channel-action {
  display: grid;
  width: 24px;
  height: 24px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    color 120ms ease,
    background-color 120ms ease;
}

.channel-action:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.channel-action.is-off {
  opacity: 0.45;
}

.channel-action.is-off:hover {
  opacity: 1;
}

.channel-empty {
  display: flex;
}

.channel-add {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border: 1px dashed var(--line);
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  cursor: pointer;
  transition:
    border-color 140ms ease,
    color 140ms ease;
}

.channel-add:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.is-hidden-channel {
  opacity: 0.55;
}

/* Fill rule and stroke detail rows share one compact label + control layout. */
.detail-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-label {
  flex: 0 0 48px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 16px;
}

.stroke-details {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.segmented {
  display: inline-flex;
  flex: 1;
  gap: 2px;
  min-width: 0;
  height: 36px;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
}

.segment {
  flex: 1 1 0;
  min-width: 0;
  height: 30px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: 12px;
  line-height: 30px;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.segment:hover:not(:disabled) {
  color: var(--ink);
}

.segment.is-active {
  background: var(--hover-fill);
  color: var(--ink);
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

.segment:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.segment.is-mixed:not(.is-active) {
  color: var(--muted);
}

.dash-field {
  flex: 1;
  min-width: 0;
}

.field-hint {
  margin: 0;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: 11px;
  line-height: 14px;
}

/* Real-size preview strip under the toolbar: 16 / 24 / 32 px. */
.size-preview {
  display: flex;
  flex: 0 0 auto;
  align-self: center;
  align-items: flex-end;
  gap: 24px;
  padding: 10px 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.size-preview__label {
  align-self: center;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 16px;
}

.size-preview__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  min-width: 32px;
}

.size-preview__px {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: 10px;
  line-height: 12px;
}
</style>
