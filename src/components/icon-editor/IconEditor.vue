<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import type { IconNode } from 'lucide'
import FormSelect from '@/components/FormSelect.vue'
import ColorPicker from '@/components/ColorPicker.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import EditCanvas from '@/components/edit/EditCanvas.vue'
import EditToolbar from '@/components/edit/EditToolbar.vue'
import UiIcon from '@/components/UiIcon.vue'
import { PRESET_COLORS, STROKE_MAX, STROKE_MIN, STROKE_STEP } from '@/constants/settings'
import { useLibraryStore, slugify } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { useEditStore } from '@/stores/edit'
import { elementsToNodes, nodesToElements } from '@/utils/icon-nodes'
import { contrastOn } from '@/utils/color'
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
const { color, paint, strokeWidth, cornerRadius, radiusEditable } = storeToRefs(editor)

/** Fixed scale: resizing a rect must never rescale the radius thumb. */
const RADIUS_MAX = 10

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

/** Appearance controls: the library sidebar's exact Color / Stroke UI plus radius. */
const colorGrid = ref<HTMLElement | null>(null)
const pickerOpen = ref(false)

const isCustomColor = computed(
  () => !(PRESET_COLORS as readonly string[]).includes(color.value),
)

const strokeStyle = computed<Record<string, string>>(() => ({
  '--progress': `${((strokeWidth.value - STROKE_MIN) / (STROKE_MAX - STROKE_MIN)) * 100}%`,
}))

const strokeLabel = computed(
  () => `${Number(strokeWidth.value.toFixed(2))}px`,
)

const togglePicker = () => {
  pickerOpen.value = !pickerOpen.value
}

const closePicker = () => {
  pickerOpen.value = false
}

const selectPreset = (preset: string) => {
  editor.color = preset
  pickerOpen.value = false
}

const applyPickerColor = (next: string) => {
  editor.color = next
}

const setStrokeFromRange = (event: Event) => {
  editor.strokeWidth = Number((event.target as HTMLInputElement).value)
}

const radiusStyle = computed<Record<string, string>>(() => ({
  '--progress': `${Math.min(100, (cornerRadius.value / RADIUS_MAX) * 100)}%`,
}))

const radiusLabel = computed(() => `${cornerRadius.value}px`)

const setRadiusFromRange = (event: Event) => {
  editor.setCornerRadius(Number((event.target as HTMLInputElement).value))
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
  if (event.key === 'Escape') {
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
        <section class="control">
          <div class="control-head">
            <span class="control-label">Color</span>
            <span class="control-value">{{ color.toUpperCase() }}</span>
          </div>

          <div ref="colorGrid" class="color-grid" role="group" aria-label="Icon color">
            <button
              v-for="preset in PRESET_COLORS"
              :key="preset"
              type="button"
              class="swatch"
              :class="{ 'is-active': color === preset }"
              :aria-label="`Use color ${preset}`"
              :aria-pressed="color === preset"
              :title="preset"
              @click="selectPreset(preset)"
            >
              <span class="swatch-fill" :style="{ backgroundColor: preset }">
                <UiIcon
                  v-if="color === preset"
                  name="Check"
                  :size="12"
                  :stroke-width="2.6"
                  :color="contrastOn(preset)"
                />
              </span>
            </button>

            <button
              type="button"
              class="swatch swatch-custom"
              :class="{ 'is-active': isCustomColor, 'is-open': pickerOpen }"
              title="Custom color"
              aria-label="Choose a custom color"
              aria-haspopup="dialog"
              :aria-expanded="pickerOpen"
              @click="togglePicker"
            >
              <span
                class="swatch-fill"
                :class="{ 'is-gradient': !isCustomColor }"
                :style="isCustomColor ? { backgroundColor: color } : undefined"
              >
                <UiIcon
                  v-if="isCustomColor"
                  name="Check"
                  :size="12"
                  :stroke-width="2.6"
                  :color="contrastOn(color)"
                />
                <UiIcon
                  v-else
                  name="Plus"
                  :size="12"
                  :stroke-width="2.4"
                  color="#fffdf7"
                />
              </span>
            </button>
          </div>

          <ColorPicker
            v-if="pickerOpen"
            :model-value="color"
            :anchor="colorGrid"
            @update:model-value="applyPickerColor"
            @close="closePicker"
          />
        </section>

        <section v-if="paint === 'stroke'" class="control">
          <div class="control-head">
            <label class="control-label" for="editor-stroke-range">Stroke width</label>
            <output class="control-value" for="editor-stroke-range">
              {{ strokeLabel }}
            </output>
          </div>

          <div class="range-field" :style="strokeStyle">
            <input
              id="editor-stroke-range"
              class="range-input"
              type="range"
              :min="STROKE_MIN"
              :max="STROKE_MAX"
              :step="STROKE_STEP"
              :value="strokeWidth"
              :aria-valuetext="`${strokeLabel} stroke width`"
              @input="setStrokeFromRange"
            />
          </div>
        </section>

        <section v-if="radiusEditable" class="control">
          <div class="control-head">
            <label class="control-label" for="editor-radius-range">Radius</label>
            <output class="control-value" for="editor-radius-range">
              {{ radiusLabel }}
            </output>
          </div>

          <div class="range-field" :style="radiusStyle">
            <input
              id="editor-radius-range"
              class="range-input"
              type="range"
              min="0"
              :max="RADIUS_MAX"
              step="0.5"
              :value="cornerRadius"
              :aria-valuetext="`${radiusLabel} corner radius`"
              @input="setRadiusFromRange"
            />
          </div>
        </section>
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
/* The editor reuses the library's three-column frame: style controls, work
   area and inspector, each column pinned and scrolling on its own. */
.icon-editor-page {
  display: grid;
  grid-template-columns:
    calc(var(--sidebar-width) + var(--workspace-gutter))
    minmax(0, 1fr)
    calc(var(--sidebar-width) + var(--workspace-gutter));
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

/* The gutter on the divider side keeps the controls off the hairline; the
   overlay thumb rides the outer edge, exactly like the library sidebars. */
.editor-properties .editor-column__scroll {
  gap: 24px;
  padding: 24px var(--workspace-gutter) 24px 0;
}

/* Appearance controls copied from the library sidebar: same labels, same
   36px swatch grid, same progress-rail sliders. */
.control {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
}

.control-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20px;
  gap: 12px;
  line-height: 20px;
}

.control-label {
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 600;
  letter-spacing: 0;
}

.control-value {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
}

.color-grid {
  display: grid;
  grid-template-columns: repeat(6, 36px);
  gap: 8px;
}

.swatch {
  position: relative;
  display: grid;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}

.swatch::before {
  position: absolute;
  inset: 0;
  border: 1px solid transparent;
  border-radius: inherit;
  content: '';
  pointer-events: none;
  transition: border-color 150ms ease;
}

.swatch:hover::before {
  border-color: var(--line);
}

.swatch.is-active::before {
  border-color: var(--line-strong);
}

.swatch-fill {
  position: absolute;
  inset: 0;
  display: grid;
  width: 24px;
  height: 24px;
  margin: auto;
  place-items: center;
  border-radius: 50%;
  box-shadow:
    inset 0 0 0 1px rgba(0, 0, 0, 0.08),
    0 1px 2px rgba(27, 26, 22, 0.06);
}

.swatch-fill.is-gradient {
  background: conic-gradient(
    from 210deg,
    #f05a35,
    #c98918,
    #3f7a58,
    #0e8b8b,
    #2d5bff,
    #7652c9,
    #d63f70,
    #f05a35
  );
}

.swatch-custom {
  overflow: hidden;
}

.swatch-custom.is-open::before {
  border-color: var(--line-strong);
}

.range-field {
  position: relative;
  display: flex;
  align-items: center;
  height: 20px;
}

/* The rail is one thumb width shorter than the input, so at either extreme
   its end sits on the thumb's centre while the thumb stays flush with the
   panel edge. The native track is transparent and keeps the full travel. */
.range-field::before {
  position: absolute;
  top: 0;
  right: 8px;
  bottom: 0;
  left: 8px;
  height: 2px;
  margin-block: auto;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--ink) 0 var(--progress),
    var(--line) var(--progress) 100%
  );
  content: '';
  pointer-events: none;
}

.range-input {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 20px;
  margin: 0;
  padding: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.range-input::-webkit-slider-runnable-track {
  height: 16px;
  border-radius: 999px;
  background: transparent;
}

.range-input::-webkit-slider-thumb {
  width: 16px;
  height: 16px;
  appearance: none;
  border: 1.5px solid var(--ink);
  border-radius: 50%;
  background: var(--paper-card);
  box-shadow: 0 1px 3px rgba(27, 26, 22, 0.12);
  transition: box-shadow 140ms ease;
}

.range-input:hover::-webkit-slider-thumb {
  box-shadow:
    inset 0 0 0 2px rgba(27, 26, 22, 0.1),
    0 1px 3px rgba(27, 26, 22, 0.12);
}

.range-input::-moz-range-track {
  height: 16px;
  border-radius: 999px;
  background: transparent;
}

.range-input::-moz-range-progress {
  height: 2px;
  border-radius: 999px;
  background: transparent;
}

.range-input::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border: 1.5px solid var(--ink);
  border-radius: 50%;
  background: var(--paper-card);
}

/* The viewport owns the gutter: 24px on the top and left only. Its gap is
   zero because the warnings and the footer space themselves with margins. */
.editor-save .editor-column__scroll {
  gap: 0;
  padding: 24px 0 0 var(--workspace-gutter);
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
  padding: 24px var(--workspace-gutter) 0;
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
  gap: 12px;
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
  padding: 0 12px 0 11px;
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
