import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  ICON_CATEGORIES,
  getCategoryCounts,
  getIconCategory,
  type CategoryId,
} from '@/data/icon-categories'
import { ICON_LIBRARY } from '@/data/icon-library'
import type { LibraryIcon } from '@/types/icon'
import { searchIcons } from '@/utils/icon-search'

const PAGE_SIZE = 120

const CATEGORY_COUNTS = getCategoryCounts(
  ICON_LIBRARY.map((icon) => icon.name),
)

const CATEGORY_MEMBERSHIP = new Map(
  ICON_LIBRARY.map((icon) => [
    icon.name,
    getIconCategory(icon.name),
  ]),
)

export const useLibraryStore = defineStore('library', () => {
  const query = ref('')
  const category = ref<CategoryId>('all')
  const visibleCount = ref(PAGE_SIZE)
  const selectedName = ref<string | null>(
    ICON_LIBRARY[0]?.name ?? null,
  )

  const categories = computed(() =>
    ICON_CATEGORIES.map((item) => ({
      ...item,
      count: CATEGORY_COUNTS.get(item.id) ?? 0,
    })),
  )

  const categoryIcons = computed(() =>
    category.value === 'all'
      ? ICON_LIBRARY
      : ICON_LIBRARY.filter(
          (icon) =>
            CATEGORY_MEMBERSHIP.get(icon.name) === category.value,
        ),
  )

  const filteredIcons = computed(() =>
    searchIcons(categoryIcons.value, query.value),
  )

  const visibleIcons = computed(() =>
    filteredIcons.value.slice(0, visibleCount.value),
  )

  const resultCount = computed(() => filteredIcons.value.length)
  const hasMore = computed(
    () => visibleCount.value < filteredIcons.value.length,
  )

  const selectedIcon = computed<LibraryIcon | null>(() => {
    if (!selectedName.value) return null
    return (
      ICON_LIBRARY.find((icon) => icon.name === selectedName.value) ??
      null
    )
  })

  const setQuery = (value: string) => {
    query.value = value
  }

  const clearQuery = () => {
    query.value = ''
  }

  const setCategory = (value: CategoryId) => {
    category.value = value
  }

  const loadMore = () => {
    visibleCount.value = Math.min(
      visibleCount.value + PAGE_SIZE,
      filteredIcons.value.length,
    )
  }

  const selectIcon = (name: string) => {
    selectedName.value = name
  }

  const ensureSelection = () => {
    const icons = filteredIcons.value
    if (!icons.length) {
      selectedName.value = null
      return
    }

    if (!icons.some((icon) => icon.name === selectedName.value)) {
      selectedName.value = icons[0].name
    }
  }

  const resetFilters = () => {
    query.value = ''
    category.value = 'all'
  }

  watch([query, category], () => {
    visibleCount.value = PAGE_SIZE
    ensureSelection()
  })

  return {
    query,
    category,
    visibleCount,
    selectedName,
    selectedIcon,
    categories,
    filteredIcons,
    visibleIcons,
    resultCount,
    hasMore,
    setQuery,
    clearQuery,
    setCategory,
    loadMore,
    selectIcon,
    resetFilters,
  }
})
