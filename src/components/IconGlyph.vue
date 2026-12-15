<script setup lang="ts">
import { computed } from 'vue'
import type { IconNode } from 'lucide'
import type { IconPaint } from '@/types/icon'

const props = withDefaults(
  defineProps<{
    nodes: IconNode
    size?: number
    color?: string
    strokeWidth?: number
    paint?: IconPaint
  }>(),
  {
    size: 20,
    color: 'currentColor',
    strokeWidth: 2,
    paint: 'stroke',
  },
)

const elements = computed(() => props.nodes)
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    :fill="paint === 'fill' ? color : 'none'"
    :stroke="paint === 'fill' ? 'none' : color"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    :style="{ color }"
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
