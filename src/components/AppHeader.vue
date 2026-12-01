<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import { useLibraryStore } from '@/stores/library'

const library = useLibraryStore()
const { query } = storeToRefs(library)
const searchInput = ref<HTMLInputElement | null>(null)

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
    <button
      type="button"
      class="brand"
      aria-label="Forma — reset the library"
      @click="resetView"
    >
      <span class="brand-word">Forma</span>
      <span class="brand-dot" aria-hidden="true">.</span>
    </button>

    <form
      class="search"
      role="search"
      aria-label="Search icons"
      @submit.prevent
    >
      <span class="search-glyph" aria-hidden="true">
        <UiIcon name="Search" :size="14" :stroke-width="1.9" />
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
        <UiIcon name="X" :size="12" :stroke-width="2" />
      </button>
      <kbd v-else class="search-kbd" aria-hidden="true">/</kbd>
    </form>

    <span class="nav-tail" aria-hidden="true" />
  </header>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 50;
  display: grid;
  grid-template-columns: 1fr minmax(280px, 380px) 1fr;
  align-items: center;
  width: 100%;
  height: 64px;
  padding: 0 24px;
  background: linear-gradient(
    to bottom,
    rgba(247, 245, 239, 0.98) 0%,
    rgba(247, 245, 239, 0.9) 68%,
    rgba(247, 245, 239, 0) 100%
  );
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.brand {
  display: inline-flex;
  align-items: flex-start;
  justify-self: start;
  margin-left: -5px;
  padding: 2px 5px;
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
  margin: 0 0 0 1px;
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
  justify-self: center;
  width: 100%;
  height: 36px;
  padding: 0 9px 0 12px;
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(252, 251, 247, 0.84);
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 160ms ease;
}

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
  font-size: 12.5px;
  letter-spacing: 0.005em;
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
  font-size: 9px;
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

.nav-tail {
  justify-self: end;
}

@media (max-width: 900px) {
  .topbar {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 18px;
    padding: 0 16px;
  }

  .brand-word,
  .brand-dot {
    font-size: 27px;
  }

  .nav-tail {
    display: none;
  }

  .search {
    justify-self: stretch;
  }

  .search-kbd {
    display: none;
  }
}
</style>
