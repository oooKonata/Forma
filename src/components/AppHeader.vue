<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, useRoute } from 'vue-router'
import UiIcon from '@/components/UiIcon.vue'
import { useLibraryStore } from '@/stores/library'

const library = useLibraryStore()
const { query } = storeToRefs(library)
const route = useRoute()
const searchInput = ref<HTMLInputElement | null>(null)

const NAV_TABS: { label: string; to?: string; name?: string }[] = [
  { label: 'Icons', to: '/', name: 'library' },
  { label: 'Guide', to: '/guide', name: 'guide' },
  { label: 'Design', to: '/design', name: 'design' },
  { label: 'Skill', to: '/skill', name: 'skill' },
  { label: 'Games', to: '/games', name: 'games' },
  { label: 'Resource' },
  { label: 'MCP' },
  { label: 'Fonts' },
]

const isActive = (tab: { name?: string }): boolean =>
  Boolean(tab.name) && route.name === tab.name

const onLibrary = computed(() => route.name === 'library')

const resetView = () => {
  library.resetFilters()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const clearSearch = () => {
  library.clearQuery()
  searchInput.value?.focus()
}

const handleGlobalKeydown = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null
  const isTyping =
    target?.matches('input, textarea, select, [contenteditable="true"]') ??
    false

  if (
    event.key === '/' &&
    !isTyping &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey
  ) {
    event.preventDefault()
    searchInput.value?.focus()
    searchInput.value?.select()
  }

  if (
    event.key === 'Escape' &&
    document.activeElement === searchInput.value
  ) {
    library.clearQuery()
    searchInput.value?.blur()
  }
}

onMounted(() => window.addEventListener('keydown', handleGlobalKeydown))
onBeforeUnmount(() =>
  window.removeEventListener('keydown', handleGlobalKeydown),
)
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <button
        type="button"
        class="brand"
        aria-label="Forma — reset the library"
        @click="resetView"
      >
        <span class="brand-word">Forma</span>
        <span class="brand-dot" aria-hidden="true">.</span>
      </button>

      <nav class="nav-tabs" aria-label="Sections">
        <template v-for="tab in NAV_TABS" :key="tab.label">
          <RouterLink
            v-if="tab.to"
            :to="tab.to"
            class="nav-tab"
            :class="{ 'is-active': isActive(tab) }"
            :aria-current="isActive(tab) ? 'page' : undefined"
          >
            {{ tab.label }}
          </RouterLink>
          <button
            v-else
            type="button"
            class="nav-tab is-planned"
            disabled
            :title="`${tab.label} — coming soon`"
          >
            {{ tab.label }}
          </button>
        </template>
      </nav>

      <form
        v-if="onLibrary"
        class="search"
        role="search"
        aria-label="Search icons"
        @submit.prevent
      >
        <span class="search-glyph" aria-hidden="true">
          <UiIcon name="Search" :size="16" :stroke-width="1.9" />
        </span>

        <input
          ref="searchInput"
          v-model="query"
          type="search"
          placeholder="Search icons"
          aria-label="Search icons"
          autocomplete="off"
          spellcheck="false"
          enterkeyhint="search"
        />

        <button
          v-if="query"
          type="button"
          class="search-clear"
          aria-label="Clear search"
          title="Clear search"
          @click="clearSearch"
        >
          <UiIcon name="X" :size="14" :stroke-width="2" />
        </button>
        <kbd v-else class="search-kbd" aria-hidden="true">/</kbd>
      </form>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  /* A real row above the columns: full-bleed surface and hairline, with the
     content pinned to the canvas width. Nothing scrolls over the hairline. */
  position: relative;
  flex: 0 0 auto;
  height: 65px;
  overflow: hidden;
  background: rgba(252, 251, 247, 0.94);
  border-bottom: 1px solid rgba(27, 26, 22, 0.05);
}

.topbar-inner {
  --bar-height: 64px;

  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  /* Same width as the canvas so brand and search line up with the columns;
     --canvas-shift drags it with the horizontal scroll of narrower windows. */
  width: var(--workspace-max);
  max-width: none;
  height: var(--bar-height);
  margin: 0 auto;
  padding: 0 var(--workspace-padding);
  transform: translateX(var(--canvas-shift, 0px));
}

.nav-tabs {
  display: flex;
  align-self: stretch;
  justify-self: center;
}

.nav-tab {
  display: inline-flex;
  align-items: center;
  height: 100%;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
  letter-spacing: 0;
  /* The bar itself is the slot: one 64px line box, centred. */
  line-height: var(--bar-height);
  cursor: pointer;
  transition: color 150ms ease;
}

.nav-tab:hover,
.nav-tab.is-active {
  color: var(--ink);
}

.nav-tab {
  text-decoration: none;
}

.nav-tab.is-planned {
  opacity: 0.45;
  cursor: default;
}

.nav-tab.is-planned:hover {
  color: var(--muted);
}

.brand {
  display: inline-flex;
  align-items: flex-start;
  justify-self: start;
  margin-left: -4px;
  padding: 2px 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}

.brand-word {
  font-family: var(--font-serif);
  font-size: 30px;
  font-style: italic;
  font-weight: 400;
  line-height: 1;
  letter-spacing: -0.025em;
}

.brand-dot {
  display: inline-block;
  margin: 0;
  color: var(--accent);
  font-family: var(--font-serif);
  font-size: 30px;
  font-style: italic;
  line-height: 1;
  transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.brand:hover .brand-dot {
  transform: translate(2px, -3px);
}

.search {
  display: flex;
  align-items: center;
  justify-self: end;
  width: 256px;
  height: 36px;
  padding: 0 8px 0 12px;
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(252, 251, 247, 0.84);
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 160ms ease;
}

.search:hover,
.search:focus-within {
  border-color: var(--line-strong);
  background: var(--paper-raised);
  box-shadow: 0 0 0 3px rgba(27, 26, 22, 0.04);
}

.search-glyph {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  color: var(--muted);
  transition: color 160ms ease;
}

.search:focus-within .search-glyph {
  color: var(--ink);
}

.search input {
  min-width: 0;
  flex: 1;
  padding: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  letter-spacing: 0.005em;
  line-height: 20px;
}

.search input::-webkit-search-cancel-button,
.search input::-webkit-search-decoration {
  display: none;
  appearance: none;
}

.search input::placeholder {
  color: #a5a096;
  opacity: 1;
}

.search-kbd {
  display: grid;
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: #a5a096;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  line-height: 1;
}

.search:focus-within .search-kbd {
  opacity: 0;
}

.search-clear {
  display: grid;
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition:
    color 160ms ease,
    background-color 160ms ease;
}

.search-clear:hover {
  background: #eae7df;
  color: var(--ink);
}

</style>







