<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import UiIcon from '@/components/UiIcon.vue'

/**
 * Select with its own menu, so the popup can follow the design system instead of
 * the operating system's native list. The menu is exactly as wide as the field,
 * sits 4px below it, and uses the same padding/radius as the sidebar switcher.
 */
interface SelectOption {
  value: string
  label: string
}

const props = defineProps<{
  modelValue: string
  options: SelectOption[]
  label: string
  invalid?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const open = ref(false)
const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)

const selected = computed(
  () => props.options.find((option) => option.value === props.modelValue) ?? props.options[0],
)

/**
 * Closing always leaves the field in its idle state: no focus ring, no accent
 * border. Focus is only handed back when the menu closes by Esc, where the user
 * is still on the keyboard.
 */
const close = (refocus = false) => {
  open.value = false
  const node = trigger.value
  if (!node) return
  if (refocus) node.focus()
  else node.blur()
}

const toggle = () => {
  if (open.value) close(false)
  else open.value = true
}

const choose = (value: string) => {
  emit('update:modelValue', value)
  close(false)
}

const onPointerDown = (event: PointerEvent) => {
  const node = event.target as Node
  if (menu.value?.contains(node) || trigger.value?.contains(node)) return
  close(false)
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    close(true)
  }
}

watch(open, (value) => {
  if (value) {
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeydown)
  } else {
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('keydown', onKeydown)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="form-select">
    <button
      ref="trigger"
      type="button"
      class="field-input select-trigger"
      :class="{ 'is-invalid': invalid, 'is-open': open }"
      :aria-label="label"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span class="select-value">{{ selected?.label }}</span>
      <UiIcon name="ChevronDown" :size="16" class="select-caret" />
    </button>

    <div v-if="open" ref="menu" class="select-menu" role="listbox" :aria-label="label">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        class="select-option"
        :class="{ 'is-selected': option.value === modelValue }"
        role="option"
        :aria-selected="option.value === modelValue"
        @click="choose(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.form-select {
  position: relative;
  flex: 1;
  min-width: 0;
}

.select-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  height: 36px;
  padding: 0 7px 0 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 160ms ease;
}

.select-trigger.is-open,
.select-trigger:hover,
.select-trigger:focus {
  border-color: var(--line-strong);
  background: var(--paper-raised);
  outline: none;
  box-shadow: 0 0 0 3px rgba(27, 26, 22, 0.04);
}

.select-trigger.is-invalid {
  border-color: var(--accent);
}

.select-value {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.select-caret {
  flex: none;
  color: var(--muted);
  transition: transform 160ms ease;
}

.select-trigger.is-open .select-caret {
  transform: rotate(180deg);
}

.select-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  left: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  padding: 4px;
  border-radius: 8px;
  background: var(--paper-card);
  box-shadow: 0 10px 24px rgba(27, 26, 22, 0.14), 0 1px 3px rgba(27, 26, 22, 0.06);
}

.select-option {
  display: flex;
  align-items: center;
  height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  text-align: left;
  cursor: pointer;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.select-option:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.select-option.is-selected {
  color: var(--accent);
}
</style>


