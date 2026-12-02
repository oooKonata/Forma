<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import ColorPicker from '@/components/ColorPicker.vue'
import IconGlyph from '@/components/IconGlyph.vue'
import UiIcon from '@/components/UiIcon.vue'
import {
  PRESET_COLORS,
  SIZE_MAX,
  SIZE_MIN,
  SIZE_STEP,
  STROKE_MAX,
  STROKE_MIN,
  STROKE_STEP,
} from '@/constants/settings'
import { useIconActions } from '@/composables/useIconActions'
import type { CategoryId } from '@/data/icon-categories'
import { ICON_CATEGORIES, getIconCategory } from '@/data/icon-categories'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { writeClipboard } from '@/utils/clipboard'
import { contrastOn } from '@/utils/color'

const PREVIEW_SIZE = 96

const numberFormat = new Intl.NumberFormat('en-US')

const library = useLibraryStore()
const settings = useSettingsStore()
const {
  categories,
  activeAnchor,
  selectedIcon,
  hasQuery,
} = storeToRefs(library)
const {
  color,
  strokeWidth,
  size,
  isCustomColor,
  sizeProgress,
  strokeProgress,
} = storeToRefs(settings)
const { copied, copy, download } = useIconActions(selectedIcon)

const anchorItems = computed(() => categories.value)

/** Placeholder tag line until icons carry their own tags. */
const selectedCategoryLabel = computed(() => {
  const icon = selectedIcon.value
  if (!icon) return ''

  const id = getIconCategory(icon.name)
  return ICON_CATEGORIES.find((item) => item.id === id)?.label ?? ''
})

// Two flags on purpose: `nameCopied` drives the icon, `nameCopyPinned` keeps the
// button visible. The icon only flips back after the fade-out has finished, so
// the check mark never flashes back into a copy icon while still on screen.
const nameCopied = ref(false)
const nameCopyPinned = ref(false)
let nameCopyFadeTimer: number | undefined
let nameCopyIconTimer: number | undefined

const clearNameTimers = () => {
  window.clearTimeout(nameCopyFadeTimer)
  window.clearTimeout(nameCopyIconTimer)
}

const copyName = async () => {
  const name = selectedIcon.value?.name
  if (!name) return

  try {
    await writeClipboard(name)
    clearNameTimers()
    nameCopied.value = true
    nameCopyPinned.value = true

    nameCopyFadeTimer = window.setTimeout(() => {
      nameCopyPinned.value = false
      // 140ms opacity transition finishes before the icon changes back.
      nameCopyIconTimer = window.setTimeout(() => {
        nameCopied.value = false
      }, 200)
    }, 1400)
  } catch {
    clearNameTimers()
    nameCopied.value = false
    nameCopyPinned.value = false
  }
}

watch(selectedIcon, () => {
  clearNameTimers()
  nameCopied.value = false
  nameCopyPinned.value = false
})

onBeforeUnmount(() => {
  clearNameTimers()
})

const sizeStyle = computed<Record<string, string>>(() => ({
  '--progress': `${sizeProgress.value}%`,
}))

const strokeStyle = computed<Record<string, string>>(() => ({
  '--progress': `${strokeProgress.value}%`,
}))

const strokeLabel = computed(() => `${Number(strokeWidth.value.toFixed(2))}px`)

const colorGrid = ref<HTMLElement | null>(null)
const anchorList = ref<HTMLElement | null>(null)
const pickerOpen = ref(false)

/** Reveal the active anchor inside its own scroller, without moving the page. */
watch(activeAnchor, async (id) => {
  await nextTick()

  const list = anchorList.value
  const item = list?.querySelector<HTMLElement>(`[data-anchor-id="${id}"]`)
  if (!list || !item) return

  const listBox = list.getBoundingClientRect()
  const itemBox = item.getBoundingClientRect()

  if (itemBox.top < listBox.top) {
    list.scrollTop -= listBox.top - itemBox.top
  } else if (itemBox.bottom > listBox.bottom) {
    list.scrollTop += itemBox.bottom - listBox.bottom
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

const jumpTo = async (id: CategoryId) => {
  if (hasQuery.value) library.clearQuery()

  library.markJump()
  library.setAnchor(id)

  // Let the library switch between the flat "All" grid and the grouped view
  // before measuring the target section.
  await nextTick()

  if (id === 'all') {
    window.scrollTo({ top: 0 })
    return
  }

  document
    .getElementById(`icon-section-${id}`)
    ?.scrollIntoView({ block: 'start' })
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
      </div>

      <nav ref="anchorList" class="anchor-list" aria-label="Categories">
        <button
          v-for="item in anchorItems"
          :key="item.id"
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
      </nav>
    </section>

    <section class="preview" aria-label="Selected icon">
      <div class="preview-grid">
        <svg
          class="preview-lattice"
          viewBox="0 0 24 24"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line
            v-for="step in 23"
            :key="`v-${step}`"
            :x1="step"
            y1="0"
            :x2="step"
            y2="24"
          />
          <line
            v-for="step in 23"
            :key="`h-${step}`"
            x1="0"
            :y1="step"
            x2="24"
            :y2="step"
          />
        </svg>

        <IconGlyph
          v-if="selectedIcon"
          :nodes="selectedIcon.nodes"
          :size="PREVIEW_SIZE"
          :color="color"
          :stroke-width="strokeWidth"
        />
      </div>

      <div class="preview-meta">
        <div class="preview-name-row">
          <span class="preview-name">{{ selectedIcon?.name ?? '—' }}</span>
          <button
            v-if="selectedIcon"
            type="button"
            class="name-copy"
            :class="{ 'is-copied': nameCopyPinned }"
            :aria-label="nameCopied ? 'Name copied' : 'Copy icon name'"
            :title="nameCopied ? 'Copied' : 'Copy name'"
            @click="copyName"
          >
            <UiIcon
              :name="nameCopied ? 'Check' : 'Copy'"
              :size="14"
              :stroke-width="2"
            />
          </button>
        </div>
        <div class="preview-tag">{{ selectedCategoryLabel }}</div>
      </div>

      <div class="preview-actions">
        <button
          type="button"
          class="action-button is-primary"
          :disabled="!selectedIcon"
          :title="copied ? 'Copied' : 'Copy SVG'"
          aria-label="Copy SVG"
          @click="copy"
        >
          <UiIcon
            :name="copied ? 'Check' : 'Copy'"
            :size="14"
            :stroke-width="2"
          />
          <span>{{ copied ? 'Copied' : 'Copy' }}</span>
        </button>

        <button
          type="button"
          class="action-button"
          :disabled="!selectedIcon"
          title="Download SVG"
          aria-label="Download SVG"
          @click="download"
        >
          <UiIcon name="Download" :size="14" :stroke-width="2" />
          <span>Download</span>
        </button>
      </div>
    </section>
  </aside>
</template>

<style scoped>
.left-sidebar {
  position: sticky;
  top: 64px;
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px);
  padding: 24px 0;
  gap: 24px;
  /* Normal heights fit without scrolling; when the viewport gets shorter the
     whole column scrolls instead of shrinking the preview. */
  overflow-y: auto;
  scrollbar-width: none;
}

.left-sidebar::-webkit-scrollbar {
  display: none;
}

.control,
.preview {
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
  border: 1.5px solid transparent;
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
  flex: 1 1 auto;
  flex-direction: column;
  /* Header 20 + gap 8 + the list's six-row minimum: the section may never
     shrink below this, so short viewports scroll the column instead. */
  min-height: calc(28px + 6 * 32px + 5 * 2px);
  gap: 8px;
}

.anchor-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  /* Six 32px rows plus their 2px gaps stay visible no matter the height. */
  min-height: calc(6 * 32px + 5 * 2px);
  gap: 2px;
  overflow-y: auto;
  scrollbar-width: none;
}

.anchor-list::-webkit-scrollbar {
  display: none;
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
  font-size: 11px;
  font-weight: 450;
  letter-spacing: 0.005em;
  font-variant-numeric: tabular-nums;
}

.preview {
  gap: 0;
}

.preview-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 16px 0 20px;
}

.preview-name-row {
  display: flex;
  align-items: center;
  min-width: 0;
  height: 24px;
  gap: 4px;
  line-height: 24px;
}

.preview-name {
  overflow: hidden;
  min-width: 0;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-heading);
  font-weight: 500;
  letter-spacing: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Name-only copy: revealed while hovering the name row. */
.name-copy {
  display: grid;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  opacity: 0;
  transition:
    opacity 140ms ease,
    background-color 140ms ease,
    color 140ms ease;
}

.preview-name-row:hover .name-copy,
.name-copy:focus-visible,
.name-copy.is-copied {
  opacity: 1;
}

.name-copy:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.preview-tag {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  letter-spacing: 0;
  /* 16px slot for 12px text. */
  line-height: 16px;
}

.preview-grid {
  position: relative;
  display: grid;
  box-sizing: border-box;
  width: 100%;
  aspect-ratio: 1;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: transparent;
}

/* 24 cells drawn between the frame: no line ever sits on the border. */
.preview-lattice {
  position: absolute;
  inset: 0;
  color: rgba(27, 26, 22, 0.08);
  pointer-events: none;
}

.preview-lattice line {
  stroke: currentColor;
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

/* The icon glyph fills the frame; the lattice keeps its own inset. */
.preview-grid > :deep(svg:not(.preview-lattice)) {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
}

.preview-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.action-button {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 12px;
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
  letter-spacing: 0.01em;
  /* 36px slot so the 14px label sits dead centre inside the pill. */
  line-height: 36px;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease,
    opacity 150ms ease;
}

.action-button:hover:not(:disabled) {
  border-color: var(--ink);
}

.action-button.is-primary {
  border-color: var(--ink);
  background: var(--ink);
  color: var(--cream);
}

.action-button.is-primary:hover:not(:disabled) {
  background: #2a2924;
}

.action-button:disabled {
  cursor: default;
  opacity: 0.35;
}
</style>
