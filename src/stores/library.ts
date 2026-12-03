import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { ICON_CATEGORIES, getIconCategories, type CategoryId } from '@/data/icon-categories'
import { ICON_LIBRARY } from '@/data/icon-library'
import type { LibraryIcon } from '@/types/icon'
import { searchIcons } from '@/utils/icon-search'

/** An icon can sit in several Lucide categories, so this is a set per icon. */
const CATEGORY_MEMBERSHIP = new Map(
  ICON_LIBRARY.map((icon) => [
    icon.name,
    new Set<CategoryId>(getIconCategories(icon.name)),
  ]),
)

export const useLibraryStore = defineStore('library', () => {
  const query = ref('')
  /** Icons imported through the preview panel's Upload button. */
  const customIcons = ref<LibraryIcon[]>([])
  const activeAnchor = ref<CategoryId>('all')
  const jumpAt = ref(0)
  const selectedName = ref<string | null>(
    ICON_LIBRARY[0]?.name ?? null,
  )

  /** Every category with its icons, in render order — the anchor targets. */
  const sections = computed(() =>
    ICON_CATEGORIES.filter((item) => item.id !== 'all').map((item) => ({
      ...item,
      icons: ICON_LIBRARY.filter((icon) =>
        CATEGORY_MEMBERSHIP.get(icon.name)?.has(item.id),
      ),
    })),
  )

  const categories = computed(() => {
    const counts = new Map<CategoryId, number>(
      sections.value.map((section) => [section.id, section.icons.length]),
    )

    return ICON_CATEGORIES.map((item) => ({
      ...item,
      count: item.id === 'all' ? ICON_LIBRARY.length : (counts.get(item.id) ?? 0),
    }))
  })

  const hasQuery = computed(() => query.value.trim().length > 0)

  const allIcons = computed<LibraryIcon[]>(() => [...customIcons.value, ...ICON_LIBRARY])

  const searchResults = computed(() =>
    hasQuery.value ? searchIcons(allIcons.value, query.value) : [],
  )

  const resultCount = computed(() =>
    hasQuery.value ? searchResults.value.length : allIcons.value.length,
  )

  const selectedIcon = computed<LibraryIcon | null>(() => {
    if (!selectedName.value) return null
    return (
      allIcons.value.find((icon) => icon.name === selectedName.value) ??
      null
    )
  })

  const setQuery = (value: string) => {
    query.value = value
  }

  const clearQuery = () => {
    query.value = ''
  }

  const setAnchor = (value: CategoryId) => {
    activeAnchor.value = value
  }

  /** Marks a programmatic jump so the scroll spy lets it finish first. */
  const markJump = () => {
    jumpAt.value = performance.now()
  }

  const selectIcon = (name: string) => {
    selectedName.value = name
  }

  /** Adds an uploaded icon and selects it so the preview shows it at once. */
  const addCustomIcon = (icon: LibraryIcon) => {
    customIcons.value = [icon, ...customIcons.value]
    selectedName.value = icon.name
  }

  const resetFilters = () => {
    query.value = ''
    activeAnchor.value = 'all'
  }

  watch(query, (next) => {
    if (next.trim()) {
      activeAnchor.value = 'all'
      const match = searchResults.value[0]
      if (match) selectedName.value = match.name
      return
    }

    if (!allIcons.value.some((icon) => icon.name === selectedName.value)) {
      selectedName.value = ICON_LIBRARY[0]?.name ?? null
    }
  })

  return {
    query,
    activeAnchor,
    jumpAt,
    selectedName,
    selectedIcon,
    customIcons,
    categories,
    sections,
    allIcons,
    searchResults,
    hasQuery,
    resultCount,
    setQuery,
    clearQuery,
    setAnchor,
    markJump,
    selectIcon,
    addCustomIcon,
    resetFilters,
  }
})
