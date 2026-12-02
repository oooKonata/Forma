<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import IconGlyph from '@/components/IconGlyph.vue'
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
  library.selectIcon(props.icon.name)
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
    >
      <IconGlyph
        :nodes="icon.nodes"
        :size="size"
        :color="color"
        :stroke-width="strokeWidth"
      />

      <span class="tile-tooltip" aria-hidden="true">
        {{ icon.name }}
      </span>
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
  border-color: var(--paper-raised);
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
  transition: transform 170ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tile:hover :deep(svg) {
  transform: scale(1.045);
}

.tile-tooltip {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  z-index: 10;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--ink);
  color: var(--cream);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  letter-spacing: -0.01em;
  line-height: 1.2;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, -2px);
  transition:
    opacity 140ms ease,
    transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
  white-space: nowrap;
}

.tile-tooltip::before {
  position: absolute;
  top: 0;
  left: 50%;
  width: 6px;
  height: 6px;
  background: var(--ink);
  content: '';
  transform: translate(-50%, -50%) rotate(45deg);
}

.tile:hover .tile-tooltip,
.tile:focus-visible .tile-tooltip {
  opacity: 1;
  transform: translate(-50%, 0);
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

@media (hover: none), (pointer: coarse) {
  .tile-tooltip {
    display: none;
  }

  .tile:hover :deep(svg) {
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tile-wrap {
    animation: none;
  }

  .tile :deep(svg),
  .tile-tooltip {
    transform: none !important;
  }
}
</style>
