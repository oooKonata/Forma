<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import IconGlyph from '@/components/IconGlyph.vue'
import IconLattice from '@/components/IconLattice.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useIconActions } from '@/composables/useIconActions'
import { ICON_CATEGORIES, getIconCategory } from '@/data/icon-categories'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { resolveIconChannels } from '@/utils/icon-channels'
import { writeClipboard } from '@/utils/clipboard'

const PREVIEW_SIZE = 96

const router = useRouter()
const library = useLibraryStore()
const settings = useSettingsStore()
const { selectedIcon, customCategories } = storeToRefs(library)
const { color, strokeWidth } = storeToRefs(settings)
const { copied, copy, download } = useIconActions(selectedIcon)

/** Placeholder tag line until icons carry their own tags. */
const selectedCategoryLabel = computed(() => {
  const icon = selectedIcon.value
  if (!icon) return ''

  if (icon.custom) {
    return (
      customCategories.value.find(
        (category) => category.id === icon.custom?.categoryId,
      )?.label ?? 'All'
    )
  }

  const id = getIconCategory(icon.name)
  return ICON_CATEGORIES.find((item) => item.id === id)?.label ?? ''
})

/** Imported solid artwork is painted by fill, everything else by stroke. */
const selectedPaint = computed(() => selectedIcon.value?.custom?.paint ?? 'stroke')
const selectedFillColor = computed(
  () =>
    selectedIcon.value?.custom?.fillColor ??
    selectedIcon.value?.custom?.strokeColor ??
    color.value,
)
const selectedStrokeColor = computed(
  () =>
    selectedIcon.value?.custom?.strokeColor ??
    selectedIcon.value?.custom?.fillColor ??
    color.value,
)
const selectedFillOpacity = computed(
  () => selectedIcon.value?.custom?.fillOpacity ?? 1,
)
const selectedStrokeOpacity = computed(
  () => selectedIcon.value?.custom?.strokeOpacity ?? 1,
)
const selectedStroke = computed(
  () => selectedIcon.value?.custom?.strokeWidth ?? strokeWidth.value,
)
const selectedChannels = computed(() =>
  resolveIconChannels(selectedIcon.value?.custom ?? { paint: selectedPaint.value }),
)

/** Opens the metadata editor; builtin artwork is copied on save. */
const editIcon = (): void => {
  const icon = selectedIcon.value
  if (!icon) return
  void router.push({ name: 'edit', params: { name: icon.name } })
}

/** Imported icons can be renamed in place; shipped artwork is read-only. */
const canRename = computed(() => Boolean(selectedIcon.value?.custom))
const renaming = ref(false)
const renameDraft = ref('')
const renameInput = ref<HTMLInputElement | null>(null)

const startRename = (): void => {
  const icon = selectedIcon.value
  if (!icon?.custom) return

  renaming.value = true
  renameDraft.value = icon.name
  void nextTick(() => {
    renameInput.value?.focus()
    renameInput.value?.select()
  })
}

const cancelRename = (): void => {
  renaming.value = false
}

const commitRename = (): void => {
  if (!renaming.value) return

  const icon = selectedIcon.value
  renaming.value = false
  if (!icon) return

  const next = renameDraft.value.trim()
  if (!next || next === icon.name) return
  library.renameCustomIcon(icon.name, next)
}

/** One pill at a time: whichever action the pointer or focus is on. */
type PreviewAction = 'copy' | 'download' | 'edit' | 'delete'
const DEFAULT_ACTION: PreviewAction = 'copy'
const expandedAction = ref<PreviewAction>(DEFAULT_ACTION)

/**
 * The label's expanded width is measured before expanding so the pill, the
 * label and the 4px gap all interpolate over the exact same span. Matching the
 * spans is what keeps the glyph centred instead of sliding out and back.
 */
const measureLabel = (event: Event) => {
  const button = event.currentTarget as HTMLElement | null
  const label = button?.querySelector<HTMLElement>('.action-label')
  if (!button || !label) return

  const range = document.createRange()
  range.selectNodeContents(label)
  const width = Math.ceil(range.getBoundingClientRect().width)
  range.detach()

  if (width > 0) button.style.setProperty('--label-max', `${width}px`)
}

const expandAction = (action: PreviewAction, event?: Event): void => {
  if (event) measureLabel(event)
  expandedAction.value = action
}

const collapseActions = (): void => {
  expandedAction.value = DEFAULT_ACTION
}

/** Built-in icons are shipped artwork, only imports can be removed. */
const canDelete = computed(() => Boolean(selectedIcon.value?.custom))

/**
 * Deleting the only icon of a user-made library would leave an empty library
 * behind, so that delete asks first and removes the library too.
 */
const doomedLibrary = computed(() => {
  const custom = selectedIcon.value?.custom
  if (!custom) return null

  const owner = library.libraries.find((item) => item.id === custom.libraryId)
  // Lucide is shipped: deleting its icons never touches the library itself.
  if (!owner || owner.builtin) return null
  if (library.iconsOf(custom.libraryId).length > 1) return null
  return owner
})

const confirmOpen = ref(false)

const deleteIcon = (): void => {
  const name = selectedIcon.value?.name
  if (!name || !canDelete.value) return
  confirmOpen.value = true
}

const confirmDelete = (): void => {
  const name = selectedIcon.value?.name
  const libraryId = doomedLibrary.value?.id
  confirmOpen.value = false
  if (!name) return

  library.deleteCustomIcon(name)
  if (libraryId) library.deleteLibrary(libraryId)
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
  renaming.value = false
})

/** Seed every label width once, so the default expanded pill is centred too. */
const measureAllLabels = () => {
  document
    .querySelectorAll<HTMLElement>('.preview-actions .action-button')
    .forEach((button) => {
      const label = button.querySelector<HTMLElement>('.action-label')
      if (!label) return

      const range = document.createRange()
      range.selectNodeContents(label)
      const width = Math.ceil(range.getBoundingClientRect().width)
      range.detach()

      if (width > 0) button.style.setProperty('--label-max', `${width}px`)
    })
}

onMounted(() => {
  void nextTick(measureAllLabels)
})

watch([selectedIcon, copied], () => {
  void nextTick(measureAllLabels)
})

onBeforeUnmount(() => {
  clearNameTimers()
})
</script>

<template>
  <section class="preview" aria-label="Selected icon">
    <div class="preview-grid">
      <IconLattice />

      <IconGlyph
        v-if="selectedIcon"
        :nodes="selectedIcon.nodes"
        :size="PREVIEW_SIZE"
        :color="selectedStrokeColor"
        :stroke-width="selectedStroke"
        :paint="selectedPaint"
        :fill-color="selectedFillColor"
        :stroke-color="selectedStrokeColor"
        :fill-opacity="selectedFillOpacity"
        :stroke-opacity="selectedStrokeOpacity"
        :fill-enabled="selectedChannels.fillEnabled"
        :fill-visible="selectedChannels.fillVisible"
        :stroke-enabled="selectedChannels.strokeEnabled"
        :stroke-visible="selectedChannels.strokeVisible"
      />
    </div>

    <div class="preview-meta">
      <div class="preview-name-row">
        <span
          v-if="!renaming"
          class="preview-name"
          :title="canRename ? 'Double-click to rename' : undefined"
          @dblclick="startRename"
        >{{ selectedIcon?.name ?? '—' }}</span>
        <input
          v-else
          ref="renameInput"
          v-model="renameDraft"
          class="preview-rename"
          spellcheck="false"
          autocomplete="off"
          @keydown.enter.prevent="commitRename"
          @keydown.esc.prevent="cancelRename"
          @blur="commitRename"
        />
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
            :size="16"
            :stroke-width="2"
          />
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
        class="action-button is-primary"
        :class="{ 'is-expanded': expandedAction === 'copy' }"
        :disabled="!selectedIcon"
        :title="copied ? 'Copied' : 'Copy SVG'"
        aria-label="Copy SVG"
        @pointerenter="expandAction('copy', $event)"
        @focus="expandAction('copy', $event)"
        @click="copy"
      >
        <UiIcon :name="copied ? 'Check' : 'Copy'" :size="16" :stroke-width="2" />
        <span class="action-label">{{ copied ? 'Copied' : 'Copy' }}</span>
      </button>

      <button
        type="button"
        class="action-button"
        :class="{ 'is-expanded': expandedAction === 'download' }"
        :disabled="!selectedIcon"
        title="Download SVG"
        aria-label="Download SVG"
        @pointerenter="expandAction('download', $event)"
        @focus="expandAction('download', $event)"
        @click="download"
      >
        <UiIcon name="Download" :size="16" :stroke-width="2" />
        <span class="action-label">Download</span>
      </button>

      <button
        type="button"
        class="action-button"
        :class="{ 'is-expanded': expandedAction === 'edit' }"
        :disabled="!selectedIcon"
        title="Edit icon"
        aria-label="Edit icon"
        @pointerenter="expandAction('edit', $event)"
        @focus="expandAction('edit', $event)"
        @click="editIcon"
      >
        <UiIcon name="Sparkles" :size="16" :stroke-width="2" />
        <span class="action-label">Edit</span>
      </button>

      <button
        type="button"
        class="action-button"
        :class="{ 'is-expanded': expandedAction === 'delete' }"
        :disabled="!canDelete"
        :title="canDelete ? 'Delete icon' : 'Only imported icons can be deleted'"
        aria-label="Delete icon"
        @pointerenter="expandAction('delete', $event)"
        @focus="expandAction('delete', $event)"
        @click="deleteIcon"
      >
        <UiIcon name="Trash2" :size="16" :stroke-width="2" />
        <span class="action-label">Delete</span>
      </button>
    </div>

    <ConfirmDialog
      :open="confirmOpen"
      :title="`Delete “${selectedIcon?.name ?? ''}”?`"
      :body="
        doomedLibrary
          ? `This is the last icon in “${doomedLibrary.label}”, so the library will be deleted as well.`
          : 'This icon will be permanently deleted.'
      "
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="confirmOpen = false"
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

/* The icon glyph fills the frame; the lattice keeps its own inset. */
.preview-grid > :deep(svg:not(.lattice)) {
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

/* One pill at a time: 256 - 3 circles x 36 - 3 gaps x 8 = 124 for the label. */

.preview-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.action-button {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  /* Glyph + label stay a single centred group in every state. */
  justify-content: center;
  gap: 0;
  width: 36px;
  height: 36px;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
  letter-spacing: 0.01em;
  white-space: nowrap;
  transition:
    width 170ms cubic-bezier(0.2, 0.8, 0.2, 1),
    padding 170ms cubic-bezier(0.2, 0.8, 0.2, 1),
    background-color 120ms ease,
    border-color 120ms ease,
    color 120ms ease,
    opacity 120ms ease;
}

.action-button.is-expanded {
  width: calc(100% - 132px);
}


.action-label {
  max-width: 0;
  /* Shrinks with the pill instead of overflowing: overflow is what used to push
     the glyph past centre and read as a leftward bounce. */
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  margin-left: 0;
  opacity: 0;
  transition:
    max-width 170ms cubic-bezier(0.2, 0.8, 0.2, 1),
    margin-left 170ms cubic-bezier(0.2, 0.8, 0.2, 1),
    opacity 120ms ease;
}

/* `--label-max` is the measured text width, so the pill, the 4px gap and the
   label finish interpolating together and the glyph never drifts. */
.action-button.is-expanded .action-label {
  max-width: var(--label-max, 140px);
  margin-left: 4px;
  opacity: 1;
}

.action-button:hover:not(:disabled) {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.preview-rename {
  width: 100%;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  background: var(--paper-raised);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-heading);
  font-weight: 500;
  outline: none;
}

/* Copy is the primary action, so it keeps the accent plate. */
.action-button.is-primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.action-button.is-primary:hover:not(:disabled) {
  border-color: var(--accent-press);
  background: var(--accent-press);
}

.action-button:disabled {
  cursor: default;
  opacity: 0.35;
}


</style>
