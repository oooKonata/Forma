<script setup lang="ts">
import { computed } from 'vue'
import type { IconNode } from 'lucide'
import type { IconPaint } from '@/types/icon'
import { resolveIconChannels } from '@/utils/icon-channels'
import { substituteCurrentColor } from '@/utils/element-style'

const props = withDefaults(
  defineProps<{
    nodes: IconNode
    size?: number
    /** Fallback colour for both channels and plain `currentColor` usage. */
    color?: string
    strokeWidth?: number
    paint?: IconPaint
    fillColor?: string
    strokeColor?: string
    fillOpacity?: number
    strokeOpacity?: number
    /** Paint channels; absent flags derive from paint for legacy icons. */
    fillEnabled?: boolean
    fillVisible?: boolean
    strokeEnabled?: boolean
    strokeVisible?: boolean
  }>(),
  {
    size: 20,
    color: 'currentColor',
    strokeWidth: 2,
    paint: 'stroke',
    fillColor: undefined,
    strokeColor: undefined,
    fillOpacity: 1,
    strokeOpacity: 1,
    fillEnabled: undefined,
    fillVisible: undefined,
    strokeEnabled: undefined,
    strokeVisible: undefined,
  },
)

const channels = computed(() =>
  resolveIconChannels({
    paint: props.paint,
    fillEnabled: props.fillEnabled,
    fillVisible: props.fillVisible,
    strokeEnabled: props.strokeEnabled,
    strokeVisible: props.strokeVisible,
  }),
)
const fillColor = computed(() => {
  const value = props.fillColor ?? props.color
  return value === 'currentColor' ? props.color : value
})
const strokeColor = computed(() => {
  const value = props.strokeColor ?? props.color
  return value === 'currentColor' ? props.color : value
})

/**
 * `currentColor` in a fill attribute must resolve to the fill colour and in a
 * stroke attribute to the stroke colour; a single CSS `color` cannot express
 * both channels independently. Literal colours in node attrs pass through.
 */
const elements = computed(() =>
  props.nodes.map(([tag, attrs]) => {
    const next: Record<string, string | number | undefined> = {}
    for (const [key, value] of Object.entries(attrs)) {
      if (typeof value !== 'string') {
        next[key] = value
        continue
      }
      if (key === 'fill') {
        next[key] = channels.value.fillActive
          ? substituteCurrentColor(value, fillColor.value)
          : 'none'
      } else if (key === 'stroke') {
        next[key] = channels.value.strokeActive
          ? substituteCurrentColor(value, strokeColor.value)
          : 'none'
      } else next[key] = value
    }
    return [tag, next] as IconNode[number]
  }),
)
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    :fill="channels.fillActive ? fillColor : 'none'"
    :stroke="channels.strokeActive ? strokeColor : 'none'"
    :fill-opacity="channels.fillActive ? fillOpacity : undefined"
    :stroke-opacity="channels.strokeActive ? strokeOpacity : undefined"
    :stroke-width="channels.strokeActive ? strokeWidth : undefined"
    :stroke-linecap="channels.strokeActive ? 'round' : undefined"
    :stroke-linejoin="channels.strokeActive ? 'round' : undefined"
    :style="{ color: strokeColor }"
    aria-hidden="true"
    focusable="false"
  >
    <component
      :is="element[0]"
      v-for="(element, index) in elements"
      :key="index"
      v-bind="element[1]"
    />
  </svg>
</template>
