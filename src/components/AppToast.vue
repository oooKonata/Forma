<script setup lang="ts">
import UiIcon from '@/components/UiIcon.vue'
import { useToast } from '@/composables/useToast'

const { toasts, dismissToast } = useToast()
</script>

<template>
  <Teleport to="body">
    <!-- One polite live region owns the queue: screen readers announce each
         save result without the page focus moving. -->
    <div
      class="toast-region"
      role="status"
      aria-live="polite"
      aria-atomic="false"
    >
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast"
          :class="`is-${toast.tone}`"
          :role="toast.tone === 'error' ? 'alert' : undefined"
        >
          <span class="toast-mark" aria-hidden="true">
            <UiIcon
              :name="toast.tone === 'error' ? 'CircleAlert' : 'CircleCheck'"
              :size="16"
              :stroke-width="2"
            />
          </span>
          <span class="toast-text">{{ toast.message }}</span>
          <button
            type="button"
            class="toast-close"
            title="Dismiss"
            aria-label="Dismiss notification"
            @click="dismissToast(toast.id)"
          >
            <UiIcon name="X" :size="14" :stroke-width="2" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
/* Bottom-centred above the page frame, clear of the tooltip plate. */
.toast-region {
  position: fixed;
  z-index: 300;
  bottom: 24px;
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(440px, calc(100vw - 48px));
  transform: translateX(-50%);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 100%;
  padding: 10px 12px 10px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--paper-raised);
  color: var(--ink);
  box-shadow: 0 12px 32px rgba(27, 26, 22, 0.14);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 1.4;
  pointer-events: auto;
}

.toast.is-error {
  border-color: color-mix(in srgb, var(--accent) 38%, var(--line));
}

.toast-mark {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 16px;
  height: 16px;
  color: #3f7a58;
}

.toast.is-error .toast-mark {
  color: var(--accent);
}

.toast-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.toast-close {
  display: grid;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.toast-close:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active {
    transition: none;
  }
}
</style>
