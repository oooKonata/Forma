<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import IconGlyph from '@/components/IconGlyph.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useIconActions } from '@/composables/useIconActions'
import { ICON_CATEGORIES, getIconCategory } from '@/data/icon-categories'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { writeClipboard } from '@/utils/clipboard'

const PREVIEW_SIZE = 96

const library = useLibraryStore()
const settings = useSettingsStore()
const { selectedIcon } = storeToRefs(library)
const { color, strokeWidth } = storeToRefs(settings)
const { copied, copy, download } = useIconActions(selectedIcon)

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
          <UiIcon :name="nameCopied ? 'Check' : 'Copy'" :size="14" :stroke-width="2" />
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
        <UiIcon :name="copied ? 'Check' : 'Copy'" :size="14" :stroke-width="2" />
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
</template>

<style scoped>
.preview {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 0;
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
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.action-button.is-primary:hover:not(:disabled) {
  border-color: #ef4a25;
  background: #ef4a25;
}

.action-button:disabled {
  cursor: default;
  opacity: 0.35;
}
</style>
