<script setup lang="ts">
import { computed } from 'vue'
import { icons, type IconNode } from 'lucide'
import IconGlyph from '@/components/IconGlyph.vue'

const props = withDefaults(
  defineProps<{
    name: string
    size?: number
    strokeWidth?: number
    color?: string
  }>(),
  {
    size: 16,
    strokeWidth: 2,
    color: 'currentColor',
  },
)

const iconMap = icons as unknown as Record<string, IconNode>

const nodes = computed(() => iconMap[props.name] ?? [])
</script>

<template>
  <IconGlyph
    :nodes="nodes"
    :size="size"
    :stroke-width="strokeWidth"
    :color="color"
  />
</template>
