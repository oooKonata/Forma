<script setup lang="ts">
import { computed } from 'vue'
import type { IconNode } from 'lucide'
import type { IconPaint } from '@/types/icon'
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
  },
)

const fillColor = computed(() => props.fillColor ?? props.color)
const strokeColor = computed(() => props.strokeColor ?? props.color)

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
      if (key === 'fill') next[key] = substituteCurrentColor(value, fillColor.value)
      else if (key === 'stroke') {
        next[key] = substituteCurrentColor(value, strokeColor.value)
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
    :fill="paint === 'fill' ? fillColor : 'none'"
    :stroke="paint === 'fill' ? 'none' : strokeColor"
    :fill-opacity="fillOpacity"
    :stroke-opacity="strokeOpacity"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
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
