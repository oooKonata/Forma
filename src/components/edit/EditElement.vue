<script setup lang="ts">
import { computed } from 'vue'
import type { EditorElement } from '@/types/editor'
import { rectHasUniformRadii, rectRadii, rectToCommands } from '@/utils/rect-path'
import { applyCornerRadii, commandsToD } from '@/utils/svg-path'

const props = defineProps<{ element: EditorElement }>()

const d = computed(() => {
  if (props.element.kind !== 'path') return ''
  // A path the parser could not model keeps its original `d`; render it
  // verbatim so nothing disappears from the canvas.
  if (props.element.rawD && !props.element.commands.length) {
    return props.element.rawD
  }
  return commandsToD(
    applyCornerRadii(props.element.commands, props.element.cornerRadii),
  )
})

/** A mixed-radius rect cannot be a <rect>, so it is drawn as an outline. */
const rectPath = computed(() => {
  const element = props.element
  if (element.kind !== 'rect' || rectHasUniformRadii(element)) return ''
  return commandsToD(rectToCommands(element))
})

const rectRadius = computed(() => {
  const element = props.element
  return element.kind === 'rect' ? (rectRadii(element)[0] ?? 0) : 0
})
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
  <path
    v-else-if="element.kind === 'rect' && rectPath"
    :d="rectPath"
  />
  <rect
    v-else-if="element.kind === 'rect'"
    :x="element.x"
    :y="element.y"
    :width="element.width"
    :height="element.height"
    :rx="rectRadius"
  />
  <line
    v-else
    :x1="element.x1"
    :y1="element.y1"
    :x2="element.x2"
    :y2="element.y2"
  />
</template>
