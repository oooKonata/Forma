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
.icon-tooltip {
  position: fixed;
  z-index: 80;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  background: var(--ink);
  color: var(--cream);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  letter-spacing: 0;
  line-height: 24px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, -2px);
  transition:
    opacity 140ms ease,
    transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.icon-tooltip.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
}

@media (prefers-reduced-motion: reduce) {
  .icon-tooltip {
    transition: none;
  }
}
</style>
