<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import IconGlyph from '@/components/IconGlyph.vue'
import { hideIconTooltip, showIconTooltip } from '@/composables/iconTooltip'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import type { LibraryIcon } from '@/types/icon'

const props = defineProps<{
  icon: LibraryIcon
  index: number
}>()

const library = useLibraryStore()
const settings = useSettingsStore()
const { selectedName } = storeToRefs(library)
const { color, size, strokeWidth } = storeToRefs(settings)

const isSelected = computed(
  () => selectedName.value === props.icon.name,
)

const animationDelay = computed(
  () => `${Math.min(props.index, 24) * 8}ms`,
)

const select = () => {
  hideIconTooltip()
  library.selectIcon(props.icon.name)
}

const onPointerEnter = (event: PointerEvent) => {
  if (event.pointerType && event.pointerType !== 'mouse') return

  showIconTooltip(props.icon.name, event.currentTarget as Element)
}

const onFocus = (event: FocusEvent) => {
  showIconTooltip(props.icon.name, event.currentTarget as Element)
}
</script>

<template>
  <li
    class="tile-wrap"
    :style="{ animationDelay }"
  >
    <button
      type="button"
      class="tile"
      :class="{ 'is-selected': isSelected }"
      :aria-label="`Select ${icon.name}`"
      :aria-pressed="isSelected"
      @click="select"
      @pointerenter="onPointerEnter"
      @pointerleave="hideIconTooltip"
      @focus="onFocus"
      @blur="hideIconTooltip"
    >
      <IconGlyph
        :nodes="icon.nodes"
        :size="size"
        :color="color"
        :stroke-width="strokeWidth"
      />
    </button>
  </li>
</template>

<style scoped>
.tile-wrap {
  position: relative;
  min-width: 0;
  aspect-ratio: 1;
  animation: tile-in 420ms cubic-bezier(0.2, 0.75, 0.25, 1) both;
}

.tile-wrap:hover {
  z-index: 5;
}

.tile {
  position: relative;
  display: grid;
  width: 100%;
  height: 100%;
  padding: 16px;
  place-items: center;
  border: 1px solid var(--paper-card);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  transition:
    background-color 160ms ease,
    border-color 160ms ease;
}

.tile:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.tile.is-selected {
  border-color: var(--ink);
}

.tile:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

.tile :deep(svg) {
  display: block;
  overflow: visible;
}

@keyframes tile-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tile-wrap {
    animation: none;
  }
}
</style>
