<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import { useEditorStore } from '@/stores/editor'
import type { EditorElement } from '@/types/editor'
import { commandsToD } from '@/utils/svg-path'

const store = useEditorStore()
const { elements, selectedId } = storeToRefs(store)

const KIND_ICON: Record<EditorElement['kind'], string> = {
  path: 'Spline',
  circle: 'Circle',
  rect: 'Square',
  line: 'Minus',
}

const KIND_LABEL: Record<EditorElement['kind'], string> = {
  path: 'Path',
  circle: 'Circle',
  rect: 'Rect',
  line: 'Line',
}

const label = (element: EditorElement): string => {
  if (element.kind === 'circle') {
    return `${element.cx} ${element.cy} · r${element.r}`
  }
  if (element.kind === 'rect') {
    return `${element.width} × ${element.height}`
  }
  if (element.kind === 'line') {
    return `${element.x1} ${element.y1} → ${element.x2} ${element.y2}`
  }
  return commandsToD(element.commands)
}

const rows = computed(() =>
  elements.value.map((element) => ({
    id: element.id,
    kind: element.kind,
    icon: KIND_ICON[element.kind],
    name: KIND_LABEL[element.kind],
    detail: label(element),
  })),
)
</script>

<template>
  <div class="panel">
    <div class="panel-head">
      <span>Elements</span>
      <span class="panel-count">{{ rows.length }}</span>
    </div>

    <div v-if="!rows.length" class="empty">Nothing on the canvas yet.</div>

    <ul v-else class="layers">
      <li v-for="row in rows" :key="row.id">
        <button
          type="button"
          class="layer"
          :class="{ 'is-active': selectedId === row.id }"
          @click="store.select(row.id)"
        >
          <UiIcon :name="row.icon" :size="15" class="layer-icon" />
          <span class="layer-text">
            <span class="layer-name">{{ row.name }}</span>
            <span class="layer-detail">{{ row.detail }}</span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper);
  min-height: 0;
  flex: 1 1 auto;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 20px;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  color: var(--ink);
}

.panel-count {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.empty {
  padding: 8px 0;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  color: var(--muted);
}

.layers {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
  min-height: 0;
  scrollbar-width: thin;
}

.layer {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  text-align: left;
  transition: background 120ms ease, color 120ms ease;
}

.layer:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.layer.is-active {
  background: var(--hover-fill);
  color: var(--accent);
}

.layer-icon {
  flex: 0 0 auto;
}

.layer-text {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.layer-name {
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
  flex: 0 0 auto;
}

.layer-detail {
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0.8;
}
</style>
