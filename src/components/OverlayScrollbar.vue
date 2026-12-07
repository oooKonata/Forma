<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

/**
 * Minimal overlay scrollbar for an element scroller: no track, no arrows, and it
 * never takes layout width. The host element keeps `position: relative`; the
 * thumb floats at its right edge and only shows while the area is hovered or
 * actively scrolling.
 */
const props = defineProps<{
  target: HTMLElement | null
  /** Pin to the window edge instead of the host element's right edge. */
  fixed?: boolean
}>()

const MIN_THUMB = 40
const IDLE_DELAY = 900

const thumbTop = ref(0)
const thumbHeight = ref(0)
const visible = ref(false)

let hideTimer: number | undefined
let frame = 0
let observer: ResizeObserver | null = null
let bound: HTMLElement | null = null

const update = () => {
  const element = props.target
  if (!element) return

  const { scrollTop, scrollHeight, clientHeight } = element
  if (scrollHeight <= clientHeight + 1) {
    thumbHeight.value = 0
    return
  }

  const height = Math.max(MIN_THUMB, Math.round((clientHeight / scrollHeight) * clientHeight))
  const maxTop = clientHeight - height

  thumbHeight.value = height
  thumbTop.value = Math.max(0, Math.round((scrollTop / (scrollHeight - clientHeight)) * maxTop))
}

const hideLater = (delay: number) => {
  window.clearTimeout(hideTimer)
  hideTimer = window.setTimeout(() => {
    visible.value = false
  }, delay)
}

const reveal = () => {
  update()
  if (!thumbHeight.value) return

  visible.value = true
  hideLater(IDLE_DELAY)
}

const onScroll = () => {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    reveal()
  })
}

const onEnter = () => {
  window.clearTimeout(hideTimer)
  reveal()
}

const onLeave = () => {
  window.clearTimeout(hideTimer)
  hideLater(200)
}

const startDrag = (event: PointerEvent) => {
  const element = props.target
  if (!element || event.button !== 0) return

  event.preventDefault()

  const { scrollHeight, clientHeight } = element
  const range = scrollHeight - clientHeight
  if (range <= 1) return

  const height = Math.max(MIN_THUMB, Math.round((clientHeight / scrollHeight) * clientHeight))
  const maxTop = Math.max(1, clientHeight - height)
  const startY = event.clientY
  const startTop = element.scrollTop

  visible.value = true
  window.clearTimeout(hideTimer)

  const move = (moveEvent: PointerEvent) => {
    const delta = ((moveEvent.clientY - startY) / maxTop) * range
    element.scrollTop = Math.min(range, Math.max(0, startTop + delta))
  }

  const stop = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', stop)
    window.removeEventListener('pointercancel', stop)
    reveal()
  }

  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', stop)
  window.addEventListener('pointercancel', stop)
}

const detach = () => {
  if (!bound) return

  bound.removeEventListener('scroll', onScroll)
  bound.removeEventListener('pointerenter', onEnter)
  bound.removeEventListener('pointerleave', onLeave)
  observer?.disconnect()
  observer = null
  bound = null
}

const attach = (element: HTMLElement | null) => {
  detach()
  if (!element) return

  bound = element
  element.addEventListener('scroll', onScroll, { passive: true })
  element.addEventListener('pointerenter', onEnter)
  element.addEventListener('pointerleave', onLeave)

  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => update())
    observer.observe(element)
  }

  update()
}

watch(() => props.target, attach, { immediate: true, flush: 'post' })

onBeforeUnmount(() => {
  detach()
  window.clearTimeout(hideTimer)
  if (frame) cancelAnimationFrame(frame)
})
</script>

<template>
  <div
    class="overlay-scrollbar"
    :class="{ 'is-visible': visible, 'is-fixed': fixed }"
    aria-hidden="true"
  >
    <div
      v-show="thumbHeight > 0"
      class="overlay-thumb"
      :style="{ top: `${thumbTop}px`, height: `${thumbHeight}px` }"
      @pointerdown="startDrag"
    />
  </div>
</template>

<style scoped>
.overlay-scrollbar {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 6;
  width: 8px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease;
}

.overlay-scrollbar.is-visible {
  opacity: 1;
}

/* Full-page views: the thumb belongs to the window edge, not the canvas. */
.overlay-scrollbar.is-fixed {
  position: fixed;
  top: var(--topbar-height, 65px);
  right: 0;
  bottom: 0;
}

.overlay-thumb {
  position: absolute;
  /* 6px bar, 2px off the edge that bounds the column. */
  right: 2px;
  width: 6px;
  border-radius: 999px;
  background: rgba(27, 26, 22, 0.18);
  cursor: default;
  pointer-events: auto;
  transition: background-color 150ms ease;
}

.overlay-thumb:hover {
  background: rgba(27, 26, 22, 0.3);
}
</style>

