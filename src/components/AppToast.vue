<script setup lang="ts">
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import { useToastStore } from '@/stores/toast'

const toast = useToastStore()
const { current } = storeToRefs(toast)
</script>

<template>
  <Transition name="toast">
    <div
      v-if="current"
      :key="current.id"
      class="toast"
      role="status"
      aria-live="polite"
    >
      <UiIcon name="Check" :size="13" :stroke-width="2.2" />
      <span>{{ current.text }}</span>
    </div>
  </Transition>
</template>

<style scoped>
.toast {
  position: fixed;
  bottom: 24px;
  left: 50%;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 999px;
  background: var(--ink);
  box-shadow: 0 10px 28px rgba(27, 26, 22, 0.18);
  color: var(--cream);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.015em;
  line-height: 1;
  pointer-events: none;
  transform: translateX(-50%);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 170ms ease,
    transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 6px) scale(0.98);
}
</style>
