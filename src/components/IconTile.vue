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
  isNew?: boolean
}>()

const library = useLibraryStore()
const settings = useSettingsStore()
const { selectedName } = storeToRefs(library)

const iconPaint = computed(() => props.icon.custom?.paint ?? 'stroke')
const iconFillColor = computed(
  () =>
    props.icon.custom?.fillColor ??
    props.icon.custom?.strokeColor ??
    settings.color,
)
const iconStrokeColor = computed(
  () =>
    props.icon.custom?.strokeColor ??
    props.icon.custom?.fillColor ??
    settings.color,
)
const iconFillOpacity = computed(() => props.icon.custom?.fillOpacity ?? 1)
const iconStrokeOpacity = computed(() => props.icon.custom?.strokeOpacity ?? 1)
const iconStroke = computed(
  () => props.icon.custom?.strokeWidth ?? settings.strokeWidth,
)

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
      :style="{
        '--icon-fill-color': iconFillColor,
        '--icon-stroke-color': iconStrokeColor,
        '--icon-fill-opacity': String(iconFillOpacity),
        '--icon-stroke-opacity': String(iconStrokeOpacity),
        '--icon-color': iconStrokeColor,
        '--icon-stroke': String(iconStroke),
      }"
      :class="{
        'is-selected': isSelected,
        'is-fill': iconPaint === 'fill',
        'is-custom': !!icon.custom,
        'is-new': isNew,
      }"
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
        :color="iconStrokeColor"
        :stroke-width="iconStroke"
        :paint="iconPaint"
        :fill-color="iconFillColor"
        :stroke-color="iconStrokeColor"
        :fill-opacity="iconFillOpacity"
        :stroke-opacity="iconStrokeOpacity"
      />
    </button>
  </li>
</template>

<style scoped>
.tile-wrap {
  position: relative;
  min-width: 0;
  aspect-ratio: 1;
  /* Off-screen tiles skip rendering: dragging Size then only repaints the
     visible rows instead of invalidating all 2,168 glyphs. */
  content-visibility: auto;
  contain-intrinsic-size: auto 56px;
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
  padding: 0;
  place-items: center;
  border: 1px solid var(--paper-card);
  border-radius: 12px;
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
  border-color: var(--accent);
}

.tile:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

/* The card is fixed; the glyph is painted entirely from the grid's CSS
   variables, so dragging Size/Stroke recolours pixels instead of re-rendering
   thousands of components. */
.tile :deep(svg) {
  display: block;
  width: var(--icon-size, 24px);
  height: var(--icon-size, 24px);
  flex: none;
  overflow: visible;
  stroke: var(--icon-stroke-color, var(--icon-color, currentColor));
  stroke-width: var(--icon-stroke, 2);
  stroke-opacity: var(--icon-stroke-opacity, 1);
  fill-opacity: var(--icon-fill-opacity, 1);
}

/* Filled imports paint their solid shapes with the fill colour variable. */
.tile.is-fill :deep(svg) {
  fill: var(--icon-fill-color, var(--icon-color, currentColor));
  stroke: none;
}

/* A quiet dot marks artwork the user imported, without touching the glyph. */
.tile.is-new::after {
  content: '';
  position: absolute;
  top: 7px;
  right: 7px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.55;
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

