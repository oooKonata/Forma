<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { hideIconTooltip, iconTooltipState } from '@/composables/iconTooltip'

const tip = ref<HTMLElement | null>(null)
const left = ref(0)

const EDGE = 8

const place = async () => {
  if (!iconTooltipState.visible) return

  await nextTick()

  const node = tip.value

  if (!node) return

  const half = node.offsetWidth / 2
  const min = half + EDGE
  const max = window.innerWidth - half - EDGE

  left.value = Math.min(Math.max(iconTooltipState.x, min), Math.max(min, max))
}

watch(
  () => [iconTooltipState.visible, iconTooltipState.x, iconTooltipState.y],
  place,
  { flush: 'post' },
)

const hide = () => hideIconTooltip()

onMounted(() => {
  window.addEventListener('scroll', hide, true)
  window.addEventListener('resize', hide)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', hide, true)
  window.removeEventListener('resize', hide)
})
</script>

<template>
  <Teleport to="body">
    <div
      ref="tip"
      class="icon-tooltip"
      :class="{ 'is-visible': iconTooltipState.visible }"
      :style="{ left: `${left}px`, top: `${iconTooltipState.y}px` }"
      aria-hidden="true"
    >
      {{ iconTooltipState.name }}
    </div>
  </Teleport>
</template>

<style scoped>
/* Lucide-style label: 24px plate, 6px radius, 8px side padding, and the label
   centred by filling the whole 24px slot with its line box (no flex jiggle). */
.icon-tooltip {
  position: fixed;
  z-index: 80;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--tooltip-bg);
  color: var(--tooltip-ink);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  letter-spacing: 0;
  line-height: 24px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, 2px) scale(0.96);
  transform-origin: 50% 0;
  transition:
    opacity 120ms ease,
    transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.icon-tooltip.is-visible {
  opacity: 1;
  transform: translate(-50%, 0) scale(1);
}

@media (prefers-reduced-motion: reduce) {
  .icon-tooltip {
    transition: none;
  }
}
</style>
