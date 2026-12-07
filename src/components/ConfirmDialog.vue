<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    body: string
    confirmLabel?: string
    cancelLabel?: string
    tone?: 'danger' | 'default'
  }>(),
  {
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    tone: 'danger',
  },
)

const emit = defineEmits<{ confirm: []; cancel: [] }>()

const confirmButton = ref<HTMLButtonElement | null>(null)

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('cancel')
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      window.addEventListener('keydown', onKeydown)
      void nextTick(() => confirmButton.value?.focus())
      return
    }

    window.removeEventListener('keydown', onKeydown)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="confirm-backdrop" @pointerdown.self="emit('cancel')">
      <div
        class="confirm-panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
      >
        <div class="confirm-copy">
          <h2 id="confirm-title" class="confirm-title">{{ title }}</h2>
          <p id="confirm-body" class="confirm-body">{{ body }}</p>
        </div>

        <div class="confirm-actions">
          <button type="button" class="confirm-button" @click="emit('cancel')">
            {{ cancelLabel }}
          </button>
          <button
            ref="confirmButton"
            type="button"
            class="confirm-button"
            :class="tone === 'danger' ? 'is-danger' : 'is-accent'"
            @click="emit('confirm')"
          >
            {{ confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.confirm-backdrop {
  position: fixed;
  z-index: 200;
  display: grid;
  inset: 0;
  padding: 24px;
  place-items: center;
  background: rgba(27, 26, 22, 0.28);
  animation: confirm-fade 120ms ease;
}

.confirm-panel {
  display: flex;
  flex-direction: column;
  width: min(380px, 100%);
  gap: 24px;
  padding: 24px;
  /* No border: the dialog sits on a dimmed backdrop, the shadow is enough. */
  border: 0;
  border-radius: 12px;
  background: var(--paper-card);
  box-shadow: 0 18px 48px rgba(27, 26, 22, 0.18);
  animation: confirm-rise 140ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.confirm-copy {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.confirm-title {
  margin: 0;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-heading);
  font-weight: 550;
  letter-spacing: 0;
  line-height: 24px;
}

.confirm-body {
  margin: 0;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  letter-spacing: 0;
  line-height: 1.5;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.confirm-button {
  height: 36px;
  padding: 0 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
  letter-spacing: 0.01em;
  transition:
    background-color 120ms ease,
    border-color 120ms ease,
    color 120ms ease;
}

.confirm-button:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.confirm-button.is-accent {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.confirm-button.is-accent:hover {
  border-color: var(--accent-press);
  background: var(--accent-press);
}

.confirm-button.is-danger {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.confirm-button.is-danger:hover {
  border-color: var(--accent-press);
  background: var(--accent-press);
}

@keyframes confirm-fade {
  from {
    opacity: 0;
  }
}

@keyframes confirm-rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .confirm-backdrop,
  .confirm-panel {
    animation: none;
  }
}
</style>
