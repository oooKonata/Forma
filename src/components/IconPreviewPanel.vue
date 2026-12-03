<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import type { IconNode } from 'lucide'
import IconGlyph from '@/components/IconGlyph.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useIconActions } from '@/composables/useIconActions'
import { ICON_CATEGORIES, getIconCategory } from '@/data/icon-categories'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { writeClipboard } from '@/utils/clipboard'
import { makeSvg } from '@/utils/svg'

const PREVIEW_SIZE = 96

const library = useLibraryStore()
const settings = useSettingsStore()
const { selectedIcon } = storeToRefs(library)
const { color, strokeWidth, size } = storeToRefs(settings)
const { copied, copy, download } = useIconActions(selectedIcon)

/** Placeholder tag line until icons carry their own tags. */
const selectedCategoryLabel = computed(() => {
  const icon = selectedIcon.value
  if (!icon) return ''

  const id = getIconCategory(icon.name)
  return ICON_CATEGORIES.find((item) => item.id === id)?.label ?? ''
})

/** The exact markup the copy/download buttons hand out. */
const svgCode = computed(() => {
  const icon = selectedIcon.value
  if (!icon) return ''

  return makeSvg(icon.nodes, {
    color: color.value,
    size: size.value,
    strokeWidth: strokeWidth.value,
  })
})

const codeScroll = ref<HTMLElement | null>(null)

type PreviewAction = 'copy' | 'beautify' | 'download' | 'upload'

const DEFAULT_ACTION: PreviewAction = 'copy'

/**
 * One pill is long at a time: hovering or focusing a pill expands it and
 * folds the others back into 36px circles; leaving the row returns to Copy.
 * The switch is instant — no width animation to interrupt.
 */
const expandedAction = ref<PreviewAction>(DEFAULT_ACTION)

/**
 * Once the file picker opens the pointer belongs to the OS dialog, so Upload
 * drops back to its circle straight away and only re-expands after the
 * pointer has genuinely left the row and come back.
 */
const uploadPickerOpen = ref(false)
const expandAction = (action: PreviewAction): void => {
  if (action === 'upload' && uploadPickerOpen.value) return

  expandedAction.value = action
}
const releaseUpload = (): void => {
  uploadPickerOpen.value = false
}
const collapseActions = (): void => {
  expandedAction.value = DEFAULT_ACTION
}

const fileInput = ref<HTMLInputElement | null>(null)

/** Uploads are preview-only: the parsed shapes join the library as custom icons. */
const triggerUpload = () => fileInput.value?.click()

const openUpload = (): void => {
  // The picker takes the pointer hostage: fold the pill back to its circle
  // right away instead of leaving it stuck in the hover state.
  expandedAction.value = DEFAULT_ACTION
  uploadPickerOpen.value = true
  triggerUpload()
}

/** Reserved for the upcoming AI pass: the icon gets retraced and swapped. */
const beautifyIcon = (): void => {
  if (!selectedIcon.value) return
}

const readNodes = (root: Element): IconNode =>
  Array.from(root.children).flatMap((child) => {
    const attributes = Object.fromEntries(
      Array.from(child.attributes).map((attribute) => [attribute.name, attribute.value]),
    )

    // Drop the size decorations so the icon keeps the shared 24px viewBox.
    delete attributes.width
    delete attributes.height

    const tag = child.tagName.toLowerCase()
    return tag ? [[tag, attributes] as IconNode[number]] : []
  })

const onFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    const document_ = new DOMParser().parseFromString(await file.text(), 'image/svg+xml')
    const root = document_.documentElement
    if (!root || root.tagName.toLowerCase() !== 'svg') return

    const nodes = readNodes(root)
    if (!nodes.length) return

    const name = file.name.replace(/\.svg$/i, '').trim() || 'Uploaded icon'
    library.addCustomIcon({ name, nodes, aliases: [], searchText: name.toLowerCase() })
  } catch {
    // A malformed file leaves the current selection untouched.
  }
}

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
</script>

<template>
  <section class="preview" aria-label="Selected icon">
    <div class="preview-grid">
      <svg
        class="preview-lattice"
        viewBox="0 0 24 24"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <line v-for="step in 23" :key="`v-${step}`" :x1="step" y1="0" :x2="step" y2="24" />
        <line v-for="step in 23" :key="`h-${step}`" x1="0" :y1="step" x2="24" :y2="step" />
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
          <UiIcon :name="nameCopied ? 'Check' : 'Copy'" :size="16" :stroke-width="2" />
        </button>
      </div>
      <div class="preview-tag">{{ selectedCategoryLabel }}</div>
    </div>

    <div
      class="preview-actions"
      @pointerleave="collapseActions"
      @focusout="collapseActions"
    >
      <button
        type="button"
        class="action-button"
        :class="{ 'is-expanded': expandedAction === 'copy' }"
        :disabled="!selectedIcon"
        :title="copied ? 'Copied' : 'Copy SVG'"
        aria-label="Copy SVG"
        @pointerenter="expandAction('copy')"
        @focus="expandAction('copy')"
        @click="copy"
      >
        <UiIcon :name="copied ? 'Check' : 'Copy'" :size="16" :stroke-width="2" />
        <span class="action-label">{{ copied ? 'Copied' : 'Copy' }}</span>
      </button>

      <button
        type="button"
        class="action-button"
        :class="{ 'is-expanded': expandedAction === 'beautify' }"
        :disabled="!selectedIcon"
        title="Beautify with AI"
        aria-label="Beautify with AI"
        @pointerenter="expandAction('beautify')"
        @focus="expandAction('beautify')"
        @click="beautifyIcon"
      >
        <UiIcon name="Sparkles" :size="16" :stroke-width="2" />
        <span class="action-label">Beautify</span>
      </button>

      <button
        type="button"
        class="action-button"
        :class="{ 'is-expanded': expandedAction === 'download' }"
        :disabled="!selectedIcon"
        title="Download SVG"
        aria-label="Download SVG"
        @pointerenter="expandAction('download')"
        @focus="expandAction('download')"
        @click="download"
      >
        <UiIcon name="Download" :size="16" :stroke-width="2" />
        <span class="action-label">Download</span>
      </button>

      <button
        type="button"
        class="action-button"
        :class="{ 'is-expanded': expandedAction === 'upload' }"
        title="Upload an SVG"
        aria-label="Upload an SVG"
        @pointerenter="expandAction('upload')"
        @pointerleave="releaseUpload"
        @focus="expandAction('upload')"
        @click="openUpload"
      >
        <UiIcon name="Upload" :size="16" :stroke-width="2" />
        <span class="action-label">Upload</span>
      </button>
    </div>

    <div class="code-panel">
      <pre ref="codeScroll" class="code-scroll scroll-viewport"><code>{{ svgCode }}</code></pre>
      <OverlayScrollbar :target="codeScroll" />
    </div>

    <input
      ref="fileInput"
      class="sr-only"
      type="file"
      accept="image/svg+xml,.svg"
      tabindex="-1"
      @change="onFileChange"
    />
  </section>
</template>

<style scoped>
.preview {
  display: flex;
  /* Fills the column; the square frame inside keeps its own height. */
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  gap: 0;
}

.preview-grid {
  position: relative;
  display: grid;
  /* Square, never squashed by a short window. */
  flex: 0 0 auto;
  box-sizing: border-box;
  width: 100%;
  aspect-ratio: 1;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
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

.preview-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 0;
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

.preview-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* One pill stays long; the rest fold into 36px circles.
   256 - 3 × 36 circles - 3 × 8 gaps = 124 for the expanded pill. */
.action-button {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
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
  white-space: nowrap;
  /* Geometry is not animated: the pill just changes shape on hover. */
  transition:
    background-color 120ms ease,
    border-color 120ms ease,
    color 120ms ease,
    opacity 120ms ease;
}

/* No border highlight on hover: expanding into the accent pill is the
   feedback, so the idle circles keep their hairline. */

/* The long pill is the focal one, so the accent travels with it. */
.action-button.is-expanded {
  width: calc(100% - 132px);
  padding: 0 12px;
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.action-button.is-expanded:hover:not(:disabled) {
  border-color: #ef4a25;
  background: #ef4a25;
}

.action-button:disabled {
  cursor: default;
  opacity: 0.35;
}

/* Only the long pill carries a label; circles are icon-only. */
.action-label {
  display: none;
  margin-left: 4px;
}

.is-expanded .action-label {
  display: inline;
}

/* Code preview: takes the rest of the column, scrolls on its own. */
.code-panel {
  position: relative;
  flex: 1 1 auto;
  min-height: 256px;
  margin-top: 24px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
}

.code-scroll {
  height: 100%;
  margin: 0;
  /* 10px sideways (12 elsewhere) buys the 2px the longest code line needs. */
  padding: 12px 10px;
  overflow: auto;
  overscroll-behavior: contain;
}

.code-scroll code {
  display: block;
  color: var(--muted);
  /* Code reads in a monospace stack: VSCode's Windows default (Consolas),
     macOS default (SF Mono / Menlo) and Microsoft's Cascadia. */
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.65;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
