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
  <section class="layer-list" aria-label="Layers">
    <div class="field-head">
      <span class="field-label">Layers</span>
      <span class="layer-list__count">{{ elements.length }}</span>
    </div>

    <ul v-if="rows.length" class="layer-list__items">
      <li
        v-for="row in rows"
        :key="row.element.id"
        class="layer-row"
        :class="{
          'is-active': row.active,
          'is-hidden': row.hidden,
          'is-locked': row.locked,
        }"
      >
        <button
          type="button"
          class="layer-row__select"
          :title="row.label"
          :aria-label="`Select ${row.label}`"
          :aria-pressed="row.active"
          @click="selectRow($event, row.element.id)"
        >
          <span class="layer-row__glyph" aria-hidden="true">
            <UiIcon
              :name="KIND_META[row.element.kind].icon"
              :size="14"
              :stroke-width="2"
            />
          </span>
          <span class="layer-row__label">{{ row.label }}</span>
        </button>

        <span class="layer-row__actions">
          <button
            type="button"
            class="layer-row__action"
            :disabled="row.index >= elements.length - 1"
            :title="`Bring ${row.label} forward`"
            :aria-label="`Bring ${row.label} forward`"
            @click="moveRow(row.element.id, 'up')"
          >
            <UiIcon name="ChevronUp" :size="14" :stroke-width="2" />
          </button>
          <button
            type="button"
            class="layer-row__action"
            :disabled="row.index <= 0"
            :title="`Send ${row.label} backward`"
            :aria-label="`Send ${row.label} backward`"
            @click="moveRow(row.element.id, 'down')"
          >
            <UiIcon name="ChevronDown" :size="14" :stroke-width="2" />
          </button>
          <button
            type="button"
            class="layer-row__action"
            :class="{ 'is-on': row.hidden }"
            :title="row.hidden ? `Show ${row.label}` : `Hide ${row.label}`"
            :aria-label="row.hidden ? `Show ${row.label}` : `Hide ${row.label}`"
            :aria-pressed="!row.hidden"
            @click="toggleHidden(row.element)"
          >
            <UiIcon
              :name="row.hidden ? 'EyeClosed' : 'Eye'"
              :size="14"
              :stroke-width="2"
            />
          </button>
          <button
            type="button"
            class="layer-row__action"
            :class="{ 'is-on': row.locked }"
            :title="row.locked ? `Unlock ${row.label}` : `Lock ${row.label}`"
            :aria-label="row.locked ? `Unlock ${row.label}` : `Lock ${row.label}`"
            :aria-pressed="row.locked"
            @click="toggleLocked(row.element)"
          >
            <UiIcon
              :name="row.locked ? 'Lock' : 'LockOpen'"
              :size="14"
              :stroke-width="2"
            />
          </button>
        </span>
      </li>
    </ul>

    <p v-else class="layer-list__empty">No layers yet</p>
  </section>
</template>

<style scoped>
/* A layer panel styled after the select dropdown: 32px rows with a flat
   background highlight and no gaps, so the stack reads as one list. */
.layer-list {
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

.layer-list__count {
  min-width: 16px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
  line-height: 16px;
  text-align: right;
}

.layer-list__items {
  display: flex;
  flex-direction: column;
  max-height: 176px;
  margin: 0;
  padding: 3px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  list-style: none;
  scrollbar-width: thin;
  scrollbar-color: rgba(27, 26, 22, 0.2) transparent;
}

.layer-list__items::-webkit-scrollbar {
  width: 4px;
}

.layer-list__items::-webkit-scrollbar-thumb {
  border-radius: 2px;
  background: rgba(27, 26, 22, 0.18);
}

/* One flat row: no gaps, no border on the selected row — only a background. */
.layer-row {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 8px;
  border-radius: 6px;
  transition: background-color 120ms ease;
}

.layer-row:hover {
  background: var(--hover-fill);
}

.layer-row.is-active {
  background: var(--hover-fill);
}

/* Hidden objects stay in the list but recede; the eye is their affordance. */
.layer-row.is-hidden .layer-row__select {
  opacity: 0.45;
}

.layer-row__select {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  text-align: left;
  cursor: pointer;
}

.layer-row__select:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 1px;
}

.layer-row__glyph {
  display: grid;
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  place-items: center;
  color: var(--muted);
}

.layer-row__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.layer-row__actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0;
}

/* Row actions stay hidden until the row is hovered or focused; the persistent
   state icons (hidden eye, lock) are the only exception via .is-on. */
.layer-row__action {
  display: grid;
  width: 24px;
  height: 24px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  opacity: 0;
  transition:
    background-color 120ms ease,
    color 120ms ease,
    opacity 120ms ease;
}

.layer-row:hover .layer-row__action,
.layer-row:focus-within .layer-row__action {
  opacity: 1;
}

.layer-row__action:hover:not(:disabled) {
  background: rgba(27, 26, 22, 0.07);
  color: var(--ink);
}

.layer-row__action.is-on {
  opacity: 1;
  color: var(--ink);
}

.layer-row__action:disabled {
  color: var(--line-strong);
  cursor: default;
}

.layer-list__empty {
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
