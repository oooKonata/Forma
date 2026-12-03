<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { storeToRefs } from 'pinia'
import IconTile from '@/components/IconTile.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'

/** Where a section top parks, measured from the viewport top. */
const ANCHOR_OFFSET = 64

const library = useLibraryStore()
const settings = useSettingsStore()
const {
  sections,
  allIcons,
  searchResults,
  hasQuery,
  resultCount,
  query,
  activeAnchor,
  jumpAt,
} = storeToRefs(library)
const { size } = storeToRefs(settings)

const gridStyle = computed<Record<string, string>>(() => ({
  '--icon-size': `${size.value}px`,
}))

/** "All" is one continuous grid; any other anchor shows the grouped view. */
const flatMode = computed(
  () => !hasQuery.value && activeAnchor.value === 'all',
)

/** Grouped sections carry the top offset in their own titles. */
const groupedMode = computed(() => !hasQuery.value && !flatMode.value)

let frame = 0

/** Keeps the sidebar anchors in sync with the scrolling library. */
const syncActiveAnchor = () => {
  if (hasQuery.value || flatMode.value) return
  // Let a programmatic jump finish before the spy takes over again.
  if (performance.now() - jumpAt.value < 250) return

  const targets = Array.from(
    document.querySelectorAll<HTMLElement>('[data-anchor]'),
  )
  if (!targets.length) return

  let current = targets[0]?.dataset.anchor ?? 'all'
  for (const target of targets) {
    if (target.getBoundingClientRect().top > ANCHOR_OFFSET) break
    current = target.dataset.anchor ?? current
  }

  // Land on the last section once the page bottoms out.
  const atBottom =
    window.innerHeight + window.scrollY >=
    document.documentElement.scrollHeight - 2
  if (atBottom) {
    current = targets[targets.length - 1]?.dataset.anchor ?? current
  }

  if (current !== activeAnchor.value) {
    library.setAnchor(current as typeof activeAnchor.value)
  }
}

const onScroll = () => {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    syncActiveAnchor()
  })
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  requestAnimationFrame(syncActiveAnchor)
})

watch([hasQuery, flatMode], async () => {
  await nextTick()
  syncActiveAnchor()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
  if (frame) cancelAnimationFrame(frame)
})
</script>

<template>
  <section
    class="library"
    :class="{ 'is-grouped': groupedMode }"
    aria-label="Icon library"
  >
    <ul
      v-if="!hasQuery && flatMode"
      class="icon-grid"
      :style="gridStyle"
    >
      <IconTile
        v-for="(icon, index) in allIcons"
        :key="icon.name"
        :icon="icon"
        :index="index"
      />
    </ul>

    <template v-else-if="!hasQuery">
      <section
        v-for="section in sections"
        :id="`icon-section-${section.id}`"
        :key="section.id"
        class="library-section"
        :data-anchor="section.id"
        :aria-label="section.label"
      >
        <header class="section-head">
          <span class="section-label">{{ section.label }}</span>
        </header>

        <ul class="icon-grid" :style="gridStyle">
          <IconTile
            v-for="(icon, index) in section.icons"
            :key="icon.name"
            :icon="icon"
            :index="index"
          />
        </ul>
      </section>
    </template>

    <ul
      v-else-if="searchResults.length"
      class="icon-grid"
      :style="gridStyle"
    >
      <IconTile
        v-for="(icon, index) in searchResults"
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
  </section>
</template>

<style scoped>
.library {
  min-height: 420px;
  padding-top: 24px;
}

/* Section titles already bring their own 24px; no extra top offset. */
.library.is-grouped {
  padding-top: 0;
}

.library-section {
  scroll-margin-top: 64px;
}

.section-head {
  display: flex;
  align-items: center;
  padding: 24px 0 16px 8px;
}

.section-label {
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-title);
  font-weight: 500;
  letter-spacing: 0;
  /* 20px slot carries the 16px title, so no extra wrapper is needed. */
  line-height: 20px;
}

.icon-grid {
  display: grid;
  /* Fixed cards: the glyph size never changes the card or the column count. */
  grid-template-columns: repeat(12, var(--card-size, 56px));
  gap: 8px;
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
  gap: 16px;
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
  font-size: var(--text-small);
  letter-spacing: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

