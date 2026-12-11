<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import ColorPicker from '@/components/ColorPicker.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useLibraryScroll } from '@/composables/scrollTarget'
import {
  PRESET_COLORS,
  SIZE_MAX,
  SIZE_MIN,
  SIZE_STEP,
  STROKE_MAX,
  STROKE_MIN,
  STROKE_STEP,
} from '@/constants/settings'
import type { AnchorId, CustomCategoryId, LibraryId } from '@/types/icon'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { contrastOn } from '@/utils/color'

const numberFormat = new Intl.NumberFormat('en-US')

const library = useLibraryStore()
const settings = useSettingsStore()
const getLibraryScroll = useLibraryScroll()
const {
  categories,
  activeAnchor,
  hasQuery,
  libraries,
  activeLibrary,
  activeLibraryId,
} = storeToRefs(library)
const {
  color,
  strokeWidth,
  size,
  isCustomColor,
  sizeProgress,
  strokeProgress,
} = storeToRefs(settings)

const anchorItems = computed(() => categories.value)

const removeCategory = (id: string) => {
  library.deleteCategory(id as CustomCategoryId)
}

/**
 * Source menu in the Categories head. Every entry is a library — the shipped
 * Lucide set, the default Custom bucket, or one the user created — and picking
 * one swaps the whole column: its categories, its counts, its grid.
 */
const sourceMenuOpen = ref(false)
const sourceWrap = ref<HTMLElement | null>(null)

const toggleSourceMenu = () => {
  sourceMenuOpen.value = !sourceMenuOpen.value
}

const selectSource = (id: LibraryId) => {
  library.setActiveLibrary(id)
  sourceMenuOpen.value = false
}

const focusSourceInput = () =>
  nextTick(() => {
    sourceWrap.value?.querySelector<HTMLInputElement>('.source-input')?.focus()
  })
const renamingLibrary = ref<LibraryId | null>(null)
const renameDraft = ref('')


const startRenamingLibrary = (id: LibraryId, label: string) => {
  renamingLibrary.value = id
  renameDraft.value = label
  void focusSourceInput()
}

const commitRename = () => {
  const id = renamingLibrary.value
  if (!id) return
  library.renameLibrary(id, renameDraft.value)
  renamingLibrary.value = null
  renameDraft.value = ''
}

const cancelRename = () => {
  renamingLibrary.value = null
  renameDraft.value = ''
}

const closeSourceMenu = () => {
  sourceMenuOpen.value = false
}

const onSourcePointerDown = (event: PointerEvent) => {
  if (sourceWrap.value?.contains(event.target as Node)) return
  sourceMenuOpen.value = false
}

watch(sourceMenuOpen, (open) => {
  if (open) document.addEventListener('pointerdown', onSourcePointerDown)
  else document.removeEventListener('pointerdown', onSourcePointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onSourcePointerDown)
})



const sizeStyle = computed<Record<string, string>>(() => ({
  '--progress': `${sizeProgress.value}%`,
}))

const strokeStyle = computed<Record<string, string>>(() => ({
  '--progress': `${strokeProgress.value}%`,
}))

const strokeLabel = computed(() => `${Number(strokeWidth.value.toFixed(2))}px`)

const colorGrid = ref<HTMLElement | null>(null)
const sidebar = ref<HTMLElement | null>(null)
const pickerOpen = ref(false)

/** Reveal the active anchor inside the column, without moving the page. */
watch(activeAnchor, async (id) => {
  await nextTick()

  const column = sidebar.value
  const item = column?.querySelector<HTMLElement>(`[data-anchor-id="${id}"]`)
  if (!column || !item) return

  const box = column.getBoundingClientRect()
  const itemBox = item.getBoundingClientRect()
  const margin = 8

  if (itemBox.top < box.top + margin) {
    column.scrollTop -= box.top + margin - itemBox.top
  } else if (itemBox.bottom > box.bottom - margin) {
    column.scrollTop += itemBox.bottom - (box.bottom - margin)
  }
})

const togglePicker = () => {
  pickerOpen.value = !pickerOpen.value
}

const closePicker = () => {
  pickerOpen.value = false
}

const selectPreset = (preset: string) => {
  settings.setColor(preset)
  pickerOpen.value = false
}

const applyPickerColor = (next: string) => {
  settings.setColor(next)
}

const jumpTo = async (id: AnchorId) => {
  if (hasQuery.value) library.clearQuery()

  library.markJump()
  library.setAnchor(id)

  // Let the library switch between the flat "All" grid and the grouped view
  // before measuring the target section.
  await nextTick()

  const viewport = getLibraryScroll()

  if (id === 'all') {
    viewport?.scrollTo({ top: 0 })
    sidebar.value?.scrollTo({ top: 0 })
    return
  }

  const target = document.getElementById(`icon-section-${id}`)
  if (!viewport) return
  if (!target) {
    // A category with no icons renders no section: fall back to the flat list.
    library.setAnchor('all')
    viewport.scrollTo({ top: 0 })
    return
  }

  // Park the section at the top of its own scroll region, not the page.
  const top =
    target.getBoundingClientRect().top -
    viewport.getBoundingClientRect().top +
    viewport.scrollTop

  viewport.scrollTo({ top })
}

const setSizeFromRange = (event: Event) => {
  settings.setSize(Number((event.target as HTMLInputElement).value))
}

const setStrokeFromRange = (event: Event) => {
  settings.setStrokeWidth(Number((event.target as HTMLInputElement).value))
}
</script>

<template>
  <aside class="left-sidebar" aria-label="Appearance and categories">
    <div ref="sidebar" class="left-sidebar__scroll scroll-viewport">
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

    <section class="control">
      <div class="control-head">
        <label class="control-label" for="stroke-range">Stroke width</label>
        <output class="control-value" for="stroke-range">
          {{ strokeLabel }}
        </output>
      </div>

      <div class="range-field" :style="strokeStyle">
        <input
          id="stroke-range"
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

    <section class="control">
      <div class="control-head">
        <label class="control-label" for="size-range">Size</label>
        <output class="control-value" for="size-range">
          {{ size }}px
        </output>
      </div>

      <div class="range-field" :style="sizeStyle">
        <input
          id="size-range"
          class="range-input"
          type="range"
          :min="SIZE_MIN"
          :max="SIZE_MAX"
          :step="SIZE_STEP"
          :value="size"
          :aria-valuetext="`${size} pixels`"
          @input="setSizeFromRange"
        />
      </div>
    </section>

    <section class="anchors">
      <div class="control-head">
        <span class="control-label">Categories</span>

        <div ref="sourceWrap" class="source" @keydown.escape="closeSourceMenu">
          <button
            type="button"
            class="source-trigger"
            :class="{ 'is-open': sourceMenuOpen }"
            aria-haspopup="listbox"
            :aria-expanded="sourceMenuOpen"
            :title="`Library: ${activeLibrary.label}`"
            @click="toggleSourceMenu"
          >
            <span class="source-label">{{ activeLibrary.label }}</span>
            <UiIcon
              name="ChevronDown"
              :size="16"
              :stroke-width="2"
              class="source-caret"
            />
          </button>

          <div
            v-if="sourceMenuOpen"
            class="source-menu"
            role="listbox"
            aria-label="Icon library"
          >
            <div
              v-for="item in libraries"
              :key="item.id"
              class="source-row"
            >
              <input
                v-if="renamingLibrary === item.id"
                
                v-model="renameDraft"
                class="source-input"
                aria-label="Library name"
                spellcheck="false"
                autocomplete="off"
                @keydown.esc.prevent="cancelRename"
                @keydown.enter.prevent="commitRename"
                @blur="commitRename"
              />
              <button
                v-else
                type="button"
                role="option"
                class="source-option"
                :class="{ 'is-active': item.id === activeLibraryId }"
                :aria-selected="item.id === activeLibraryId"
                @click="selectSource(item.id)"
              >
                {{ item.label }}
              </button>

              <button
                v-if="!item.builtin && renamingLibrary !== item.id"
                type="button"
                class="source-rename"
                :title="`Rename “${item.label}”`"
                :aria-label="`Rename library ${item.label}`"
                @click.stop="startRenamingLibrary(item.id, item.label)"
              >
                <UiIcon name="Pencil" :size="12" :stroke-width="2" />
              </button>
            </div>


          </div>
        </div>
      </div>

      <nav class="anchor-list" aria-label="Categories">
        <div
          v-for="item in anchorItems"
          :key="item.id"
          class="anchor-row"
        >
          <button
            type="button"
            class="anchor"
            :data-anchor-id="item.id"
            :class="{ 'is-active': activeAnchor === item.id }"
            :aria-current="activeAnchor === item.id ? 'true' : undefined"
            @click="jumpTo(item.id)"
          >
            <span class="anchor-label">{{ item.label }}</span>
            <span class="anchor-count">
              {{ numberFormat.format(item.count) }}
            </span>
          </button>

          <button
            v-if="item.custom"
            type="button"
            class="anchor-remove"
            :title="`Delete “${item.label}”`"
            :aria-label="`Delete category ${item.label}`"
            @click.stop="removeCategory(item.id)"
          >
            <UiIcon name="X" :size="12" :stroke-width="2" />
          </button>
        </div>
      </nav>
    </section>

    </div>

    <OverlayScrollbar :target="sidebar" />
  </aside>
</template>

<style scoped>
/* The column is a pinned frame; only its inner viewport scrolls, so the
   overlay thumb can sit on the column's own right edge. */
.left-sidebar {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.left-sidebar__scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  gap: 24px;
  /* No bottom padding: the last category label carries its own 24px, so the
     list scrolls all the way to the viewport edge and only the final row
     rests 24px above it. */
  padding: 24px var(--workspace-padding) 0 var(--workspace-padding);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.control {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
}

.control {
  gap: 8px;
}

.control-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20px;
  gap: 12px;
  /* Line box fills the 20px slot so both sizes sit on the same optical center. */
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

/* Source selector: the trigger shares the 20px Categories baseline; the menu
   drops from it with a 12px inset, 12px radius and flush 32px rows. */
.source {
  position: relative;
  display: flex;
}

.source-trigger {
  display: flex;
  align-items: center;
  height: 20px;
  padding: 0;
  gap: 2px;
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 400;
  letter-spacing: 0.005em;
  transition: color 150ms ease;
}

.source-trigger:hover,
.source-trigger.is-open {
  color: var(--ink);
}

.source-caret {
  display: block;
  transition: transform 160ms ease;
}

.source-trigger.is-open .source-caret {
  transform: rotate(180deg);
}

.source-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 20;
  min-width: 148px;
  padding: 4px;
  border-radius: 8px;
  background: var(--paper-card);
  box-shadow: 0 10px 24px rgba(27, 26, 22, 0.08);
}

.source-option {
  display: flex;
  align-items: center;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 400;
  letter-spacing: 0;
  text-align: left;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.source-option:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.source-option.is-active {
  color: var(--accent);
}

/* Libraries are rows so a custom one can reveal its rename control. */
.source-row {
  position: relative;
  display: flex;
  align-items: center;
}

.source-row .source-option {
  flex: 1;
  min-width: 0;
  padding-right: 26px;
}

.source-rename {
  position: absolute;
  top: 50%;
  right: 4px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  opacity: 0;
  transform: translateY(-50%);
  transition:
    opacity 120ms ease,
    color 120ms ease,
    background-color 120ms ease;
}

.source-row:hover .source-rename,
.source-rename:focus-visible {
  opacity: 1;
}

.source-rename:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.source-input {
  flex: 1;
  width: 100%;
  min-width: 0;
  height: 36px;
  padding: 0 7px 0 11px;
  border: 1px solid var(--accent);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  letter-spacing: 0;
  outline: none;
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

/* The native track is as tall as the thumb, so the thumb centres itself and
   needs no negative margin; the visible 2px rail is drawn by .range-field. */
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

/* Hover cue stays inside the thumb: an outward ring or a scale would be
   clipped at the track ends and would re-trigger the sidebar scrollbar. */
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

.anchors {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.anchor-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  /* Trailing breath that belongs to the last label, not to the column. */
  padding-bottom: 24px;
}

/* Fixed 32px rows, content centred; only hover insets the text by 4px. */
.anchor {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 32px;
  margin: 0;
  padding: 0;
  gap: 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  text-align: left;
  /* 32px slot: label and count share one centred line box. */
  line-height: 32px;
  transition:
    background-color 150ms ease,
    color 150ms ease,
    padding 150ms ease;
}

.anchor:hover {
  padding: 0 8px;
  background: var(--hover-fill);
  color: var(--ink);
}

.anchor.is-active {
  color: var(--accent);
}

.anchor-label {
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 450;
  letter-spacing: 0.005em;
}

.anchor-count {
  color: inherit;
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  font-weight: 450;
  letter-spacing: 0.005em;
  font-variant-numeric: tabular-nums;
  transition: opacity 120ms ease;
}

/* Custom categories get a delete button that trades places with the count on
   hover, so the right edge stays aligned with the shipped rows. */
.anchor-row {
  position: relative;
  display: flex;
  align-items: center;
}

.anchor-row > .anchor {
  flex: 1;
  min-width: 0;
}

.anchor-remove {
  position: absolute;
  top: 50%;
  right: 2px;
  display: grid;
  width: 22px;
  height: 22px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  opacity: 0;
  transform: translateY(-50%);
  transition: opacity 140ms ease, color 140ms ease, background-color 140ms ease;
}

.anchor-row:hover .anchor-remove,
.anchor-remove:focus-visible {
  opacity: 1;
}

.anchor-row:has(.anchor-remove):hover .anchor-count {
  opacity: 0;
}

.anchor-remove:hover {
  background: var(--hover-fill);
  color: var(--accent);
}

</style>













