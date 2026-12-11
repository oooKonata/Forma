<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import EmptySearch from '@/components/EmptySearch.vue'
import IconTile from '@/components/IconTile.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useLibraryScroll } from '@/composables/scrollTarget'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'

const router = useRouter()
const getLibraryScroll = useLibraryScroll()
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
  activeLibraryId,
  jumpAt,
} = storeToRefs(library)
const { color, size, strokeWidth } = storeToRefs(settings)

/* The tiles are painted entirely from these three variables: the glyphs never
   re-render, only the CSS custom properties change. */
const gridStyle = computed<Record<string, string>>(() => ({
  '--icon-size': `${size.value}px`,
  '--icon-color': color.value,
  '--icon-stroke': String(strokeWidth.value),
}))

/** "All" is one continuous grid; any other anchor shows the grouped view. */
const flatMode = computed(
  () => !hasQuery.value && activeAnchor.value === 'all',
)

/** Grouped sections carry the top offset in their own titles. */
const groupedMode = computed(() => !hasQuery.value && !flatMode.value)

/* Freshly imported icons get one dot; the flag is cleared right after painting,
   so the next visit (or a reload) is quiet. Covers both mount and an import
   that lands while this page is already open. */
const newNames = ref<Set<string>>(new Set())

const freshNames = computed(() =>
  library
    .iconsOf(activeLibraryId.value)
    .filter((icon) => icon.custom?.isNew)
    .map((icon) => icon.name),
)

watch(
  freshNames,
  (names) => {
    if (!names.length) return
    newNames.value = new Set(names)
    library.markIconsSeen(names)
  },
  { immediate: true },
)

const startImport = () => {
  void router.push({ name: 'import' })
}

let frame = 0
let scroller: HTMLElement | null = null

/** Keeps the sidebar anchors in sync with the scrolling library. */
const syncActiveAnchor = () => {
  if (hasQuery.value || flatMode.value) return
  // Let a programmatic jump finish before the spy takes over again.
  if (performance.now() - jumpAt.value < 250) return

  const viewport = getLibraryScroll()
  if (!viewport) return

  const targets = Array.from(
    viewport.querySelectorAll<HTMLElement>('[data-anchor]'),
  )
  if (!targets.length) return

  // The section that crossed the viewport's own top edge is the active one.
  const edge = viewport.getBoundingClientRect().top

  let current = targets[0]?.dataset.anchor ?? 'all'
  for (const target of targets) {
    if (target.getBoundingClientRect().top > edge) break
    current = target.dataset.anchor ?? current
  }

  // Land on the last section once the region bottoms out.
  const atBottom =
    viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 2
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

/** The library scrolls itself now, so the spy binds to that element. */
const bindScroller = () => {
  const next = getLibraryScroll()
  if (next === scroller) return

  scroller?.removeEventListener('scroll', onScroll)
  scroller = next
  scroller?.addEventListener('scroll', onScroll, { passive: true })
  syncActiveAnchor()
}

onMounted(async () => {
  // A library created in the import page but never filled has no reason to live.
  library.pruneEmptyLibraries()
  await nextTick()
  bindScroller()
  window.addEventListener('resize', onScroll)
})

watch([hasQuery, flatMode], async () => {
  await nextTick()
  bindScroller()
  syncActiveAnchor()
})

onBeforeUnmount(() => {
  scroller?.removeEventListener('scroll', onScroll)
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
      v-if="!hasQuery && flatMode && allIcons.length"
      class="icon-grid"
      :style="gridStyle"
    >
      <IconTile
        v-for="(icon, index) in allIcons"
        :key="icon.name"
        :icon="icon"
        :index="index"
        :is-new="newNames.has(icon.name)"
      />
    </ul>

    <template v-else-if="!hasQuery && allIcons.length">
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
            :is-new="newNames.has(icon.name)"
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
        :is-new="newNames.has(icon.name)"
      />
    </ul>

    <div
      v-else-if="!hasQuery && !allIcons.length"
      class="empty"
      role="status"
      aria-label="This library has no icons yet"
    >
      <UiIcon
        class="empty-glyph"
        name="Upload"
        :size="32"
        :stroke-width="1.35"
      />
      <span class="empty-query">This library is empty</span>
      <button type="button" class="empty-action" @click="startImport">
        Import an icon
      </button>
    </div>

    <EmptySearch
      v-else-if="hasQuery && !resultCount"
      :query="query"
      @clear="library.clearQuery()"
    />

    <p class="sr-only" aria-live="polite">
      {{ resultCount }} {{ resultCount === 1 ? 'icon' : 'icons' }}
    </p>
  </section>
</template>

<style scoped>
.library {
  min-height: 420px;
}

/* The viewport owns the top inset now; the first section title must not
   repeat it, while later titles keep their 24px section gap. */
.library-section:first-child .section-head {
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
  /* Fixed columns: the glyph size never changes the card or the column count.
     The 12 tracks fill the padded centre column (760px at the 1416 canvas). */
  grid-template-columns: repeat(12, minmax(0, 1fr));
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

.empty-action {
  height: 34px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  cursor: pointer;
  transition:
    border-color 120ms ease,
    background-color 120ms ease;
}

.empty-action:hover {
  border-color: var(--ink);
  background: var(--paper-raised);
}
</style>



