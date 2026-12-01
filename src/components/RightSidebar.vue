<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import IconGlyph from '@/components/IconGlyph.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useIconActions } from '@/composables/useIconActions'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { makeSvg } from '@/utils/svg'

const library = useLibraryStore()
const settings = useSettingsStore()
const { selectedIcon } = storeToRefs(library)
const { color, strokeWidth, size } = storeToRefs(settings)
const { copied, copy, download } = useIconActions(selectedIcon)

const svgCode = computed(() => {
  if (!selectedIcon.value) return ''

  return makeSvg(selectedIcon.value.nodes, {
    color: color.value,
    size: size.value,
    strokeWidth: strokeWidth.value,
  })
})
</script>

<template>
  <aside class="right-sidebar" aria-label="Icon preview and code">
    <div class="preview-grid" aria-hidden="true">
      <IconGlyph
        v-if="selectedIcon"
        :nodes="selectedIcon.nodes"
        :size="264"
        :color="color"
        :stroke-width="strokeWidth"
      />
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

    <div class="details">
      <div class="icon-name">{{ selectedIcon?.name ?? '—' }}</div>
      <pre class="svg-code"><code>{{ svgCode }}</code></pre>
    </div>
  </aside>
</template>

<style scoped>
.right-sidebar {
  position: sticky;
  top: 64px;
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px);
  padding: 20px 0 24px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.preview-grid {
  position: relative;
  display: grid;
  flex: 0 0 auto;
  width: 100%;
  aspect-ratio: 1;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
  background-color: var(--paper-card);
  background-image:
    linear-gradient(
      to right,
      rgba(27, 26, 22, 0.08) 1px,
      transparent 1px
    ),
    linear-gradient(
      to bottom,
      rgba(27, 26, 22, 0.08) 1px,
      transparent 1px
    );
  background-size: calc(100% / 24) calc(100% / 24);
}

.preview-grid :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}

.preview-actions {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 10px;
}

.action-button {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 12px;
  gap: 7px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.01em;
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

.details {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  margin-top: 18px;
}

.icon-name {
  flex: 0 0 auto;
  margin-bottom: 9px;
  overflow: hidden;
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: -0.01em;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.svg-code {
  flex: 1;
  min-height: 120px;
  margin: 0;
  padding: 10px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgba(252, 251, 247, 0.62);
  color: #6d6a60;
  font-family: var(--font-mono);
  font-size: 9.5px;
  line-height: 1.6;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.svg-code code {
  font: inherit;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

@media (max-width: 1180px) {
  .action-button {
    padding: 0 8px;
    font-size: 10px;
  }
}

@media (max-width: 900px) {
  .right-sidebar {
    position: static;
    height: auto;
    max-height: none;
    padding: 12px 0 0;
    overflow: visible;
  }

  .preview-grid {
    width: 220px;
  }

  .preview-actions,
  .details {
    width: 220px;
  }

  .svg-code {
    max-height: 260px;
  }
}
</style>
