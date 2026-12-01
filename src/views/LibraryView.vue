<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useInfiniteScroll } from '@/composables/useInfiniteScroll'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import IconTile from '@/components/IconTile.vue'
import UiIcon from '@/components/UiIcon.vue'

const library = useLibraryStore()
const settings = useSettingsStore()
const { visibleIcons, hasMore, visibleCount, query, resultCount } =
  storeToRefs(library)
const { size } = storeToRefs(settings)

const sentinel = ref<HTMLElement | null>(null)
const gridStyle = computed<Record<string, string>>(() => ({
  '--icon-size': `${size.value}px`,
}))

useInfiniteScroll({
  target: sentinel,
  canLoadMore: hasMore,
  revision: visibleCount,
  onLoad: library.loadMore,
})

watch(query, (nextQuery, previousQuery) => {
  if (nextQuery && !previousQuery) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
})
</script>

<template>
  <section class="library" aria-label="Icon library">
    <ul
      v-if="visibleIcons.length"
      class="icon-grid"
      :style="gridStyle"
    >
      <IconTile
        v-for="(icon, index) in visibleIcons"
        :key="icon.name"
        :icon="icon"
        :index="index"
      />
    </ul>

    <div
      v-else
      class="empty"
      role="status"
      :aria-label="`No icons match ${query}`"
    >
      <UiIcon
        class="empty-glyph"
        name="SearchX"
        :size="32"
        :stroke-width="1.35"
      />
      <span class="empty-query">{{ query }}</span>
    </div>

    <p class="sr-only" aria-live="polite">
      {{ resultCount }} {{ resultCount === 1 ? 'icon' : 'icons' }}
    </p>

    <div ref="sentinel" class="sentinel" aria-hidden="true" />
  </section>
</template>

<style scoped>
.library {
  min-height: 420px;
}

.icon-grid {
  display: grid;
  grid-template-columns: repeat(
    auto-fill,
    minmax(calc(var(--icon-size, 24px) + 32px), 1fr)
  );
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 430px;
  gap: 17px;
  border: 1px dashed var(--line-strong);
  border-radius: 8px;
  color: var(--muted);
}

.empty-glyph {
  opacity: 0.55;
}

.empty-query {
  max-width: min(420px, 72vw);
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sentinel {
  width: 100%;
  height: 1px;
}

@media (max-width: 620px) {
  .empty {
    min-height: 340px;
    border-radius: 8px;
  }
}
</style>
