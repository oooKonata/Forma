<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import { useEditStore } from '@/stores/edit'
import type { EditorElement } from '@/types/editor'

/**
 * The object list mirrors the canvas stack: the topmost element reads first,
 * so the arrows move a row the same way it moves on screen.
 */
const store = useEditStore()
const { elements, selectedIds } = storeToRefs(store)

const KIND_META: Record<
  EditorElement['kind'],
  { icon: string; label: string }
> = {
  path: { icon: 'PenTool', label: 'Path' },
  line: { icon: 'Minus', label: 'Line' },
  rect: { icon: 'Square', label: 'Rect' },
  circle: { icon: 'Circle', label: 'Ellipse' },
}

type ElementRow = {
  element: EditorElement
  index: number
  label: string
  active: boolean
  hidden: boolean
  locked: boolean
}

const rows = computed<ElementRow[]>(() => {
  const counts: Partial<Record<EditorElement['kind'], number>> = {}
  const list = elements.value.map((element, index) => {
    const next = (counts[element.kind] ?? 0) + 1
    counts[element.kind] = next
    return {
      element,
      index,
      label: `${KIND_META[element.kind].label} ${next}`,
      active: selectedIds.value.includes(element.id),
      hidden: Boolean(element.hidden),
      locked: Boolean(element.locked),
    }
  })
  // Later elements paint on top, so list them first like a layers panel.
  return list.reverse()
})

const selectRow = (event: MouseEvent, id: string): void => {
  store.selectMany([id], event.shiftKey)
}

/** The arrows reuse the store's layer order so one snapshot backs each move. */
const moveRow = (id: string, direction: 'up' | 'down'): void => {
  store.select(id)
  if (direction === 'up') store.raiseSelection()
  else store.lowerSelection()
}

const toggleHidden = (element: EditorElement): void => {
  store.setElementHidden(element.id, !element.hidden)
}

const toggleLocked = (element: EditorElement): void => {
  store.setElementLocked(element.id, !element.locked)
}
</script>

<template>
  <section class="element-list" aria-label="Elements">
    <div class="field-head">
      <span class="field-label">Elements</span>
      <span class="element-list__count">{{ elements.length }}</span>
    </div>

    <ul v-if="rows.length" class="element-list__items">
      <li
        v-for="row in rows"
        :key="row.element.id"
        class="element-row"
        :class="{
          'is-active': row.active,
          'is-hidden': row.hidden,
          'is-locked': row.locked,
        }"
      >
        <button
          type="button"
          class="element-row__select"
          :title="row.label"
          :aria-label="`Select ${row.label}`"
          :aria-pressed="row.active"
          @click="selectRow($event, row.element.id)"
        >
          <span class="element-row__glyph" aria-hidden="true">
            <UiIcon :name="KIND_META[row.element.kind].icon" :size="14" />
          </span>
          <span class="element-row__label">{{ row.label }}</span>
        </button>

        <span class="element-row__actions">
          <button
            type="button"
            class="element-row__action"
            :disabled="row.index >= elements.length - 1"
            :title="`Bring ${row.label} forward`"
            :aria-label="`Bring ${row.label} forward`"
            @click="moveRow(row.element.id, 'up')"
          >
            <UiIcon name="ChevronUp" :size="14" />
          </button>
          <button
            type="button"
            class="element-row__action"
            :disabled="row.index <= 0"
            :title="`Send ${row.label} backward`"
            :aria-label="`Send ${row.label} backward`"
            @click="moveRow(row.element.id, 'down')"
          >
            <UiIcon name="ChevronDown" :size="14" />
          </button>
          <button
            type="button"
            class="element-row__action"
            :class="{ 'is-on': row.hidden }"
            :title="row.hidden ? `Show ${row.label}` : `Hide ${row.label}`"
            :aria-label="row.hidden ? `Show ${row.label}` : `Hide ${row.label}`"
            :aria-pressed="!row.hidden"
            @click="toggleHidden(row.element)"
          >
            <UiIcon :name="row.hidden ? 'EyeOff' : 'Eye'" :size="14" />
          </button>
          <button
            type="button"
            class="element-row__action"
            :class="{ 'is-on': row.locked }"
            :title="row.locked ? `Unlock ${row.label}` : `Lock ${row.label}`"
            :aria-label="row.locked ? `Unlock ${row.label}` : `Lock ${row.label}`"
            :aria-pressed="row.locked"
            @click="toggleLocked(row.element)"
          >
            <UiIcon :name="row.locked ? 'Lock' : 'LockOpen'" :size="14" />
          </button>
        </span>
      </li>
    </ul>

    <p v-else class="element-list__empty">No elements yet</p>
  </section>
</template>

<style scoped>
/* One compact stack above Position: rows scroll inside the column instead of
   pushing the inspector fields down the page. */
.element-list {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.field-label {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 16px;
}

.element-list__count {
  min-width: 16px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
  line-height: 16px;
  text-align: right;
}

.element-list__items {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 176px;
  margin: 0;
  padding: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  list-style: none;
  scrollbar-width: thin;
  scrollbar-color: rgba(27, 26, 22, 0.2) transparent;
}

.element-list__items::-webkit-scrollbar {
  width: 4px;
}

.element-list__items::-webkit-scrollbar-thumb {
  border-radius: 2px;
  background: rgba(27, 26, 22, 0.18);
}

.element-row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 1px 2px 1px 4px;
  border-radius: 6px;
  transition: background-color 120ms ease;
}

.element-row:hover {
  background: var(--hover-fill);
}

.element-row.is-active {
  background: var(--hover-fill);
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

/* Hidden objects stay in the list but recede; the eye is their affordance. */
.element-row.is-hidden .element-row__select {
  opacity: 0.45;
}

.element-row__select {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 26px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  text-align: left;
  cursor: pointer;
}

.element-row__select:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 1px;
}

.element-row__glyph {
  display: grid;
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  place-items: center;
  color: var(--muted);
}

.element-row__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.element-row__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0;
  opacity: 0;
  transition: opacity 120ms ease;
}

/* Actions appear on hover/focus, like the inspector's Reset links. */
.element-row:hover .element-row__actions,
.element-row:focus-within .element-row__actions,
.element-row.is-active .element-row__actions {
  opacity: 1;
}

.element-row__action {
  display: grid;
  width: 22px;
  height: 22px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    background-color 120ms ease,
    color 120ms ease;
}

.element-row__action:hover:not(:disabled) {
  background: var(--paper-raised);
  color: var(--ink);
}

.element-row__action.is-on {
  color: var(--accent);
}

.element-row__action:disabled {
  cursor: default;
  opacity: 0.25;
}

.element-list__empty {
  margin: 0;
  padding: 10px 12px;
  border: 1px dashed var(--line);
  border-radius: 8px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 1.4;
}
</style>
