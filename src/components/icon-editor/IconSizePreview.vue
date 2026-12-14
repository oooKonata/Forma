<script setup lang="ts">
import type { IconNode } from 'lucide'
import IconGlyph from '@/components/IconGlyph.vue'
import type { IconPaint } from '@/types/icon'

withDefaults(
  defineProps<{
    nodes: IconNode
    paint: IconPaint
    color: string
    strokeWidth: number
    sizes?: number[]
  }>(),
  {
    sizes: () => [16, 20, 24, 32, 48],
  },
)
</script>

<template>
  <section class="size-preview" aria-label="Size preview">
    <span class="field-label">Preview</span>

    <div v-if="nodes.length" class="size-preview__row">
      <figure
        v-for="size in sizes"
        :key="size"
        class="size-preview__item"
        :title="`${size}px`"
      >
        <span
          class="size-preview__frame"
          :style="{ width: `${size}px`, height: `${size}px` }"
        >
          <IconGlyph
            class="size-preview__glyph"
            :nodes="nodes"
            :size="size"
            :color="color"
            :stroke-width="strokeWidth"
            :paint="paint"
          />
        </span>
        <figcaption class="size-preview__label">{{ size }}</figcaption>
      </figure>
    </div>

    <p v-else class="size-preview__empty">No elements to preview</p>
  </section>
</template>

<style scoped>
/* The preview closes the right column's header: one quiet label over a row of
   the same glyph at the sizes the library actually renders. */
.size-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.field-label {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 16px;
}

.size-preview__row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
}

.size-preview__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin: 0;
}

/* The frame keeps the glyph's footprint exact so the sizes read at a glance. */
.size-preview__frame {
  display: grid;
  place-items: center;
  color: var(--ink);
}

.size-preview__glyph {
  display: block;
  overflow: visible;
  shape-rendering: geometricPrecision;
}

.size-preview__label {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  line-height: 1;
  text-align: center;
}

.size-preview__empty {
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
