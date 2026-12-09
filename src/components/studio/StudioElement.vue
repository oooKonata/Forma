<script setup lang="ts">
import { computed } from 'vue'
import type { EditorElement } from '@/types/editor'
import { commandsToD } from '@/utils/svg-path'

const props = defineProps<{ element: EditorElement }>()

const d = computed(() =>
  props.element.kind === 'path' ? commandsToD(props.element.commands) : '',
)
</script>

<template>
  <path
    v-if="element.kind === 'path'"
    :d="d"
    :fill-rule="element.fillRule"
  />
  <circle
    v-else-if="element.kind === 'circle'"
    :cx="element.cx"
    :cy="element.cy"
    :r="element.r"
  />
  <rect
    v-else-if="element.kind === 'rect'"
    :x="element.x"
    :y="element.y"
    :width="element.width"
    :height="element.height"
    :rx="element.rx"
  />
  <line
    v-else
    :x1="element.x1"
    :y1="element.y1"
    :x2="element.x2"
    :y2="element.y2"
  />
</template>
