<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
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
const menuStyle = ref<Record<string, string>>({})
const positioned = ref(false)

/**
 * The menu lives on the body, so the editor column's scroll clipping cannot
 * trim its shadow. It is fixed to the trigger and flips up when the field sits
 * too low in the viewport.
 */
const updateMenu = () => {
  const field = trigger.value
  if (!field) return
  const rect = field.getBoundingClientRect()
  const gap = 4
  const edge = 8
  const height = menu.value?.offsetHeight ?? 0
  let top = rect.bottom + gap
  if (height && top + height > window.innerHeight - edge) {
    const above = rect.top - gap - height
    top = above >= edge ? above : Math.max(edge, window.innerHeight - edge - height)
  }
  const left = Math.min(
    Math.max(edge, rect.left),
    Math.max(edge, window.innerWidth - edge - rect.width),
  )
  menuStyle.value = {
    top: `${top}px`,
    left: `${left}px`,
    width: `${rect.width}px`,
  }
}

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

watch(open, async (value) => {
  if (value) {
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeydown)
    window.addEventListener('scroll', updateMenu, true)
    window.addEventListener('resize', updateMenu)
    positioned.value = false
    await nextTick()
    if (!open.value) return
    updateMenu()
    positioned.value = true
  } else {
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('keydown', onKeydown)
    window.removeEventListener('scroll', updateMenu, true)
    window.removeEventListener('resize', updateMenu)
    positioned.value = false
    menuStyle.value = {}
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', updateMenu, true)
  window.removeEventListener('resize', updateMenu)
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

    <Teleport to="body">
      <div
        v-if="open"
        ref="menu"
        class="select-menu"
        :class="{ 'is-positioned': positioned }"
        :style="menuStyle"
        role="listbox"
        :aria-label="label"
      >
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
    </Teleport>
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
  background: var(--paper-raised);
  outline: none;
}

/* Ant-style states with the ink theme: black border on hover, black border
   plus the search field's quiet ring while focused or open. */
.select-trigger:hover {
  border-color: var(--ink);
}

.select-trigger.is-open,
.select-trigger:focus {
  border-color: var(--ink);
  box-shadow: 0 0 0 3px rgba(27, 26, 22, 0.04);
}

.select-trigger.is-invalid {
  border-color: var(--accent);
}

.select-value {
  overflow: hidden;
  line-height: 36px;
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
  position: fixed;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  max-height: 280px;
  padding: 4px;
  overflow-y: auto;
  border-radius: 8px;
  background: var(--paper-card);
  box-shadow: 0 10px 24px rgba(27, 26, 22, 0.08);
  visibility: hidden;
}

.select-menu.is-positioned {
  visibility: visible;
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


