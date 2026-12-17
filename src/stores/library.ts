import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { ICON_CATEGORIES, getIconCategories, type CategoryId } from '@/data/icon-categories'
import { ICON_LIBRARY } from '@/data/icon-library'
import type {
  AnchorId,
  CustomCategory,
  CustomCategoryId,
  CustomIconSource,
  IconLibrary,
  IconPaint,
  LibraryIcon,
  LibraryId,
} from '@/types/icon'
import { channelFlags, resolveIconWithChannels } from '@/utils/icon-channels'
import { searchIcons } from '@/utils/icon-search'
import {
  loadCustomLibrary,
  saveCustomLibrary,
  type StoredCustomIcon,
  type StoredCustomLibrary,
} from '@/utils/custom-library-storage'

/** An icon can sit in several Lucide categories, so this is a set per icon. */
const CATEGORY_MEMBERSHIP = new Map(
  ICON_LIBRARY.map((icon) => [
    icon.name,
    new Set<CategoryId>(getIconCategories(icon.name)),
  ]),
)

/** Lucide is the only shipped set; every other library is the user's own. */
const BUILTIN_LIBRARIES: IconLibrary[] = [
  { id: 'lucide', label: 'Lucide', builtin: true, createdAt: 0 },
]

/**
 * Libraries are only worth keeping while they hold icons. Data written by older
 * builds may carry an empty "Custom" bucket: it survives only when icons still
 * point at it, otherwise it is dropped like any other empty library.
 */
const seedLibraries = (stored: StoredCustomLibrary): IconLibrary[] => {
  const used = new Set<LibraryId>(stored.icons.map((icon) => icon.libraryId))
  const libraries = [...stored.libraries]

  if (
    used.has('custom') &&
    !libraries.some((item) => item.id === 'custom')
  ) {
    libraries.unshift({
      id: 'custom',
      label: 'Custom',
      builtin: false,
      createdAt: 0,
    })
  }

  return libraries.filter((item) => used.has(item.id))
}


export const slugify = (value: string): string => {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return slug || 'icon'
}

const normalizeAliases = (aliases: string[] | undefined): string[] => {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of aliases ?? []) {
    const alias = raw.trim()
    if (!alias || seen.has(alias.toLowerCase())) continue
    seen.add(alias.toLowerCase())
    result.push(alias)
  }
  return result
}

const hydrate = (
  entry: StoredCustomIcon,
  categoryLabel: string,
): LibraryIcon => {
  const resolved = resolveIconWithChannels(entry, entry.nodes)
  return {
  name: entry.name,
  nodes: resolved.nodes,
  aliases: entry.aliases,
  searchText: [entry.name, ...entry.aliases, categoryLabel]
    .join(' ')
    .toLowerCase(),
  custom: {
    paint: entry.paint,
    ...channelFlags(resolved.channels),
    fillColor: entry.fillColor,
    strokeColor: entry.strokeColor,
    fillOpacity: entry.fillOpacity,
    strokeOpacity: entry.strokeOpacity,
    strokeWidth: entry.strokeWidth,
    categoryId: entry.categoryId,
    libraryId: entry.libraryId,
    createdAt: entry.createdAt,
    isNew: entry.isNew,
    source: entry.source,
  },
  }
}

export type CustomIconInput = {
  name: string
  nodes: LibraryIcon['nodes']
  aliases?: string[]
  paint: IconPaint
  fillEnabled?: boolean
  fillVisible?: boolean
  strokeEnabled?: boolean
  strokeVisible?: boolean
  fillColor?: string
  strokeColor?: string
  fillOpacity?: number
  strokeOpacity?: number
  strokeWidth?: number
  categoryId: CustomCategoryId | null
  libraryId: LibraryId
  source: CustomIconSource
}

export type AddIconResult =
  | { ok: true; name: string }
  | { ok: false; reason: 'duplicate' | 'empty' | 'readonly' }

export const useLibraryStore = defineStore('library', () => {
  const stored = loadCustomLibrary()

  const query = ref('')
  const activeLibraryId = ref<LibraryId>(stored.activeLibraryId)
  /** Icons imported through the review page, newest first. */
  const customIcons = ref<LibraryIcon[]>(
    stored.icons.map((entry) =>
      hydrate(
        entry,
        stored.categories.find((category) => category.id === entry.categoryId)?.label ?? '',
      ),
    ),
  )
  const customCategories = ref<CustomCategory[]>([...stored.categories])
  const customLibraries = ref<IconLibrary[]>(seedLibraries(stored))
  // Stored data may point at a library that no longer exists (deleted bucket).
  if (
    stored.activeLibraryId !== 'lucide' &&
    !customLibraries.value.some((item) => item.id === stored.activeLibraryId)
  ) {
    activeLibraryId.value = 'lucide'
  }
  const activeAnchor = ref<AnchorId>('all')
  const jumpAt = ref(0)
  const selectedName = ref<string | null>(ICON_LIBRARY[0]?.name ?? null)

  const libraries = computed<IconLibrary[]>(() => [
    ...BUILTIN_LIBRARIES,
    ...customLibraries.value,
  ])

  const activeLibrary = computed<IconLibrary>(
    () =>
      libraries.value.find((item) => item.id === activeLibraryId.value) ??
      BUILTIN_LIBRARIES[0],
  )

  /** Categories that belong to one library, in creation order. */
  const categoriesOf = (libraryId: LibraryId) =>
    customCategories.value.filter((category) => category.libraryId === libraryId)

  const iconsOf = (libraryId: LibraryId): LibraryIcon[] => {
    const custom = customIcons.value.filter(
      (icon) => icon.custom?.libraryId === libraryId,
    )
    // Imported icons lead the shipped set, so a new import is on screen at once.
    return libraryId === 'lucide' ? [...custom, ...ICON_LIBRARY] : custom
  }

  /** Icons of the library on screen — search, counts and the grid all use it. */
  const allIcons = computed<LibraryIcon[]>(() => iconsOf(activeLibraryId.value))

  const shippedSections = computed(() =>
    activeLibraryId.value !== 'lucide'
      ? []
      : ICON_CATEGORIES.filter((item) => item.id !== 'all').map((item) => ({
          ...item,
          icons: ICON_LIBRARY.filter((icon) =>
            CATEGORY_MEMBERSHIP.get(icon.name)?.has(item.id),
          ),
        })),
  )

  const customSections = computed(() =>
    categoriesOf(activeLibraryId.value).map((category) => ({
      id: category.id,
      label: category.label,
      icons: allIcons.value.filter(
        (icon) => icon.custom?.categoryId === category.id,
      ),
      custom: true,
    })),
  )

  /** Every category with its icons, in render order — the anchor targets. */
  const sections = computed(() => {
    if (activeLibraryId.value === 'lucide') {
      return [
        ...customSections.value.filter((section) => section.icons.length > 0),
        ...shippedSections.value,
      ]
    }
    return customSections.value.filter((section) => section.icons.length > 0)
  })

  const categories = computed(() => {
    const counts = new Map<string, number>(
      sections.value.map((section) => [section.id, section.icons.length]),
    )

    if (activeLibraryId.value === 'lucide') {
      return [
        ...ICON_CATEGORIES.map((item) => ({
          id: item.id as AnchorId,
          label: item.label,
          count:
            item.id === 'all' ? allIcons.value.length : (counts.get(item.id) ?? 0),
          custom: false,
        })),
      ]
    }

    return [
      {
        id: 'all' as AnchorId,
        label: 'All',
        count: allIcons.value.length,
        custom: false,
      },
      ...categoriesOf(activeLibraryId.value)
        .filter((category) => (counts.get(category.id) ?? 0) > 0)
        .map((category) => ({
          id: category.id as AnchorId,
          label: category.label,
          count: counts.get(category.id) ?? 0,
          custom: true,
        })),
    ]
  })

  const hasQuery = computed(() => query.value.trim().length > 0)

  const searchResults = computed(() =>
    hasQuery.value ? searchIcons(allIcons.value, query.value) : [],
  )

  const resultCount = computed(() =>
    hasQuery.value ? searchResults.value.length : allIcons.value.length,
  )

  const selectedIcon = computed<LibraryIcon | null>(() => {
    if (!selectedName.value) return null
    return (
      allIcons.value.find((icon) => icon.name === selectedName.value) ?? null
    )
  })

  const setQuery = (value: string) => {
    query.value = value
  }

  const clearQuery = () => {
    query.value = ''
  }

  const setAnchor = (value: AnchorId) => {
    activeAnchor.value = value
  }

  /** Marks a programmatic jump so the scroll spy lets it finish first. */
  const markJump = () => {
    jumpAt.value = performance.now()
  }

  const selectIcon = (name: string) => {
    selectedName.value = name
  }

  const resetFilters = () => {
    query.value = ''
    activeAnchor.value = 'all'
  }

  const firstIconName = (libraryId: LibraryId): string | null =>
    iconsOf(libraryId)[0]?.name ?? null

  /* Land on the active library's first icon — imported icons lead the list. */
  if (
    !iconsOf(activeLibraryId.value).some(
      (icon) => icon.name === selectedName.value,
    )
  ) {
    selectedName.value = firstIconName(activeLibraryId.value)
  }

  const setActiveLibrary = (id: LibraryId) => {
    if (id === activeLibraryId.value) return
    activeLibraryId.value = id
    activeAnchor.value = 'all'
    query.value = ''
    selectedName.value = firstIconName(id)
    pruneEmptyCategories()
    markJump()
  }

  const isNameTaken = (name: string, libraryId: LibraryId): boolean => {
    const slug = slugify(name)
    return iconsOf(libraryId).some((icon) => slugify(icon.name) === slug)
  }

  const uniqueLibraryLabel = (label: string): boolean =>
    !libraries.value.some(
      (item) => item.label.toLowerCase() === label.trim().toLowerCase(),
    )

  const createLibrary = (label: string): IconLibrary | null => {
    const trimmed = label.trim()
    if (!trimmed || trimmed.length > 24) return null
    if (!uniqueLibraryLabel(trimmed)) return null
    if (trimmed.toLowerCase() === 'lucide') {
      return null
    }

    const slug = `lib:${slugify(trimmed)}`
    if (customLibraries.value.some((item) => item.id === slug)) return null

    const created: IconLibrary = {
      id: slug as LibraryId,
      label: trimmed,
      builtin: false,
      createdAt: Date.now(),
    }
    customLibraries.value = [...customLibraries.value, created]
    return created
  }

  const renameLibrary = (id: LibraryId, label: string): boolean => {
    const target = customLibraries.value.find((item) => item.id === id)
    if (!target) return false
    const trimmed = label.trim()
    if (!trimmed || trimmed.length > 24) return false
    if (!uniqueLibraryLabel(trimmed)) return false

    customLibraries.value = customLibraries.value.map((item) =>
      item.id === id ? { ...item, label: trimmed } : item,
    )
    return true
  }

  const makeIconName = (base: string): string => slugify(base)

  const slugCategoryLabel = (label: string): string => {
    const root = slugify(label)
    return root.slice(0, 32) || 'category'
  }

  const makeCategoryId = (label: string): CustomCategoryId => {
    const taken = new Set(customCategories.value.map((category) => category.id))
    const root = `custom:${slugCategoryLabel(label)}`
    if (!taken.has(root as CustomCategoryId)) return root as CustomCategoryId

    let index = 2
    while (taken.has(`${root}-${index}` as CustomCategoryId)) index += 1
    return `${root}-${index}` as CustomCategoryId
  }

  /** A library must always keep at least one bucket, or its icons vanish. */
  const ensureCategory = (libraryId: LibraryId = activeLibraryId.value): CustomCategoryId => {
    const first = categoriesOf(libraryId)[0]
    if (first) return first.id

    const existing = customCategories.value.find(
      (category) => category.id === 'custom:my-icons',
    )
    const category: CustomCategory = {
      id: existing ? makeCategoryId('My icons') : ('custom:my-icons' as CustomCategoryId),
      label: 'My icons',
      libraryId,
      createdAt: Date.now(),
    }
    customCategories.value = [...customCategories.value, category]
    return category.id
  }

  const createCategory = (
    label: string,
    libraryId: LibraryId = activeLibraryId.value,
  ): CustomCategory | null => {
    const trimmed = label.trim()
    if (!trimmed) return null

    const existing = categoriesOf(libraryId).find(
      (category) => category.label.toLowerCase() === trimmed.toLowerCase(),
    )
    if (existing) return existing

    const category: CustomCategory = {
      id: makeCategoryId(trimmed),
      label: trimmed.slice(0, 40),
      libraryId,
      createdAt: Date.now(),
    }
    customCategories.value = [...customCategories.value, category]
    return category
  }

  const deleteCategory = (id: CustomCategoryId): boolean => {
    const target = customCategories.value.find((category) => category.id === id)
    if (!target) return false

    const siblings = categoriesOf(target.libraryId)
    if (siblings.length <= 1) return false

    const remaining = customCategories.value.filter(
      (category) => category.id !== id,
    )
    const fallback = siblings.find((category) => category.id !== id)
    if (!fallback) return false

    customIcons.value = customIcons.value.map((icon) =>
      icon.custom?.categoryId === id
        ? { ...icon, custom: { ...icon.custom, categoryId: fallback.id } }
        : icon,
    )
    customCategories.value = remaining
    if (activeAnchor.value === id) activeAnchor.value = 'all'
    return true
  }

  const renameCategory = (id: CustomCategoryId, label: string): boolean => {
    const trimmed = label.trim()
    if (!trimmed) return false

    customCategories.value = customCategories.value.map((category) =>
      category.id === id
        ? { ...category, label: trimmed.slice(0, 40) }
        : category,
    )
    return true
  }

  const addCustomIcon = (input: CustomIconInput): AddIconResult => {
    const libraryId = input.libraryId
    const trimmed = input.name.trim()
    if (!trimmed) return { ok: false, reason: 'empty' }

    const name = makeIconName(trimmed)
    if (isNameTaken(name, libraryId)) return { ok: false, reason: 'duplicate' }

    // `categoryId: undefined` means "pick the library's default bucket";
    // `null` is a deliberate choice of All (no sub-category).
    const categoryId =
      input.categoryId === undefined ? ensureCategory(libraryId) : input.categoryId
    const category = categoryId
      ? customCategories.value.find((entry) => entry.id === categoryId)
      : undefined
    const categoryLabel = category?.label ?? ''

    const aliases = normalizeAliases(input.aliases)
    const icon: LibraryIcon = {
      name,
      nodes: input.nodes,
      aliases,
      searchText: [name, ...aliases, categoryLabel].join(' ').toLowerCase(),
      custom: {
        paint: input.paint,
        fillEnabled: input.fillEnabled,
        fillVisible: input.fillVisible,
        strokeEnabled: input.strokeEnabled,
        strokeVisible: input.strokeVisible,
        fillColor: input.fillColor,
        strokeColor: input.strokeColor,
        fillOpacity: input.fillOpacity,
        strokeOpacity: input.strokeOpacity,
        strokeWidth: input.strokeWidth,
        categoryId,
        libraryId: category?.libraryId ?? libraryId,
        createdAt: Date.now(),
        isNew: true,
        source: input.source,
      },
    }

    customIcons.value = [icon, ...customIcons.value]
    selectedName.value = name
    activeLibraryId.value = libraryId
    activeAnchor.value = 'all'
    query.value = ''
    return { ok: true, name }
  }

  /**
   * Edits an imported icon in place: rename, move to another custom library,
   * and/or re-file it under a category. Builtin icons never reach this path —
   * they are copied into a custom library instead.
   */
  const updateCustomIcon = (
    currentName: string,
    input: {
      name: string
      categoryId: CustomCategoryId | null
      libraryId: LibraryId
      nodes?: LibraryIcon['nodes']
      aliases?: string[]
      paint?: IconPaint
      fillEnabled?: boolean
      fillVisible?: boolean
      strokeEnabled?: boolean
      strokeVisible?: boolean
      fillColor?: string
      strokeColor?: string
      fillOpacity?: number
      strokeOpacity?: number
      strokeWidth?: number
      source?: CustomIconSource
    },
  ): AddIconResult => {
    const target = customIcons.value.find(
      (icon) => icon.name === currentName && Boolean(icon.custom),
    )
    const destination = libraries.value.find(
      (entry) => entry.id === input.libraryId,
    )
    const currentLibrary = target?.custom?.libraryId
    // Builtin artwork stays immutable, but a custom icon that already lives in
    // a builtin library must remain editable in place.
    if (
      !target ||
      !destination ||
      (destination.builtin && destination.id !== currentLibrary)
    ) {
      return { ok: false, reason: 'readonly' }
    }

    const trimmed = input.name.trim()
    if (!trimmed) return { ok: false, reason: 'empty' }

    const name = makeIconName(trimmed)
    const nextSlug = slugify(name)
    const duplicate = iconsOf(input.libraryId).some(
      (icon) => icon !== target && slugify(icon.name) === nextSlug,
    )
    if (duplicate) return { ok: false, reason: 'duplicate' }

    const category = input.categoryId
      ? customCategories.value.find((entry) => entry.id === input.categoryId)
      : undefined
    const libraryId = category?.libraryId ?? input.libraryId
    const categoryLabel = category?.label ?? ''

    customIcons.value = customIcons.value.map((icon) =>
      icon.name === currentName && icon.custom
        ? {
            ...icon,
            name,
            nodes: input.nodes ?? icon.nodes,
            aliases: input.aliases ? normalizeAliases(input.aliases) : icon.aliases,
            searchText: [
              name,
              ...(input.aliases ? normalizeAliases(input.aliases) : icon.aliases),
              categoryLabel,
            ]
              .join(' ')
              .toLowerCase(),
            custom: {
              ...icon.custom,
              categoryId: category?.id ?? null,
              libraryId,
              paint: input.paint ?? icon.custom.paint,
              fillEnabled: input.fillEnabled ?? icon.custom.fillEnabled,
              fillVisible: input.fillVisible ?? icon.custom.fillVisible,
              strokeEnabled: input.strokeEnabled ?? icon.custom.strokeEnabled,
              strokeVisible: input.strokeVisible ?? icon.custom.strokeVisible,
              fillColor: input.fillColor ?? icon.custom.fillColor,
              strokeColor: input.strokeColor ?? icon.custom.strokeColor,
              fillOpacity: input.fillOpacity ?? icon.custom.fillOpacity,
              strokeOpacity: input.strokeOpacity ?? icon.custom.strokeOpacity,
              strokeWidth: input.strokeWidth ?? icon.custom.strokeWidth,
              source: input.source ?? icon.custom.source,
            },
          }
        : icon,
    )
    if (selectedName.value === currentName) selectedName.value = name
    activeLibraryId.value = libraryId
    activeAnchor.value = 'all'
    query.value = ''
    return { ok: true, name }
  }

  /** The library page calls this after painting the "new" dots once. */
  const markIconsSeen = (names: string[]) => {
    if (!names.length) return

    const seen = new Set(names)
    customIcons.value = customIcons.value.map((icon) =>
      icon.custom?.isNew && seen.has(icon.name)
        ? { ...icon, custom: { ...icon.custom, isNew: false } }
        : icon,
    )
  }

  const renameCustomIcon = (name: string, nextName: string): string | null => {
    const icon = customIcons.value.find((entry) => entry.name === name)
    if (!icon) return null

    const trimmed = nextName.trim()
    if (!trimmed) return null

    const next = makeIconName(trimmed)
    if (next === name) return next

    const libraryId = icon.custom?.libraryId ?? 'custom'
    if (iconsOf(libraryId).some((entry) => entry.name === next)) return null

    customIcons.value = customIcons.value.map((entry) =>
      entry.name === name
        ? {
            ...entry,
            name: next,
            searchText: [next, ...entry.aliases].join(' ').toLowerCase(),
          }
        : entry,
    )
    if (selectedName.value === name) selectedName.value = next
    return next
  }

  const deleteCustomIcon = (name: string): void => {
    customIcons.value = customIcons.value.filter((icon) => icon.name !== name)
    if (selectedName.value === name) {
      selectedName.value = firstIconName(activeLibraryId.value)
    }
  }

  /** Every library except Lucide disappears with its last icon. */
  const deleteLibrary = (id: LibraryId): boolean => {
    if (!customLibraries.value.some((item) => item.id === id)) return false
    customLibraries.value = customLibraries.value.filter((item) => item.id !== id)
    customCategories.value = customCategories.value.filter(
      (item) => item.libraryId !== id,
    )
    customIcons.value = customIcons.value.filter(
      (icon) => icon.custom?.libraryId !== id,
    )

    if (activeLibraryId.value === id) {
      activeLibraryId.value = 'lucide'
      activeAnchor.value = 'all'
      selectedName.value = firstIconName('lucide')
      query.value = ''
    }

    return true
  }

  watch(query, (next) => {
    if (next.trim()) {
      activeAnchor.value = 'all'
      const match = searchResults.value[0]
      if (match) selectedName.value = match.name
      return
    }

    if (!allIcons.value.some((icon) => icon.name === selectedName.value)) {
      selectedName.value = firstIconName(activeLibraryId.value)
    }
  })

  /** A category only exists while it holds icons — empty ones are dropped. */
  const pruneEmptyCategories = () => {
    if (!customCategories.value.length) return

    const used = new Set(
      customIcons.value
        .map((icon) => icon.custom?.categoryId)
        .filter((id): id is CustomCategoryId => Boolean(id)),
    )
    const next = customCategories.value.filter((category) =>
      used.has(category.id),
    )
    if (next.length !== customCategories.value.length) {
      customCategories.value = next
    }
  }

  /** Same rule for libraries: one only exists while it holds icons. */
  const pruneEmptyLibraries = (): void => {
    if (!customLibraries.value.length) return

    const used = new Set(
      customIcons.value
        .map((icon) => icon.custom?.libraryId)
        .filter((id): id is LibraryId => Boolean(id)),
    )
    const next = customLibraries.value.filter((library) => used.has(library.id))
    if (next.length === customLibraries.value.length) return

    customLibraries.value = next
    customCategories.value = customCategories.value.filter((category) =>
      next.some((library) => library.id === category.libraryId),
    )

    if (!next.some((library) => library.id === activeLibraryId.value)) {
      activeLibraryId.value = 'lucide'
      activeAnchor.value = 'all'
      selectedName.value = firstIconName('lucide')
      query.value = ''
    }
  }

  watch(
    customIcons,
    () => {
      pruneEmptyCategories()
      pruneEmptyLibraries()
    },
    { immediate: true },
  )

  const writeStore = () => {
    saveCustomLibrary({
      libraries: customLibraries.value,
      categories: customCategories.value,
      activeLibraryId: activeLibraryId.value,
      icons: customIcons.value.flatMap<StoredCustomIcon>((icon) => {
        if (!icon.custom) return []
        return [
          {
            name: icon.name,
            nodes: icon.nodes,
            aliases: icon.aliases,
            paint: icon.custom.paint,
            ...(icon.custom.fillEnabled !== undefined
              ? { fillEnabled: icon.custom.fillEnabled }
              : {}),
            ...(icon.custom.fillVisible !== undefined
              ? { fillVisible: icon.custom.fillVisible }
              : {}),
            ...(icon.custom.strokeEnabled !== undefined
              ? { strokeEnabled: icon.custom.strokeEnabled }
              : {}),
            ...(icon.custom.strokeVisible !== undefined
              ? { strokeVisible: icon.custom.strokeVisible }
              : {}),
            ...(icon.custom.fillColor !== undefined
              ? { fillColor: icon.custom.fillColor }
              : {}),
            ...(icon.custom.strokeColor !== undefined
              ? { strokeColor: icon.custom.strokeColor }
              : {}),
            ...(icon.custom.fillOpacity !== undefined
              ? { fillOpacity: icon.custom.fillOpacity }
              : {}),
            ...(icon.custom.strokeOpacity !== undefined
              ? { strokeOpacity: icon.custom.strokeOpacity }
              : {}),
            ...(icon.custom.strokeWidth !== undefined
              ? { strokeWidth: icon.custom.strokeWidth }
              : {}),
            categoryId: icon.custom.categoryId,
            libraryId: icon.custom.libraryId,
            createdAt: icon.custom.createdAt,
            isNew: icon.custom.isNew,
            source: icon.custom.source,
          },
        ]
      }),
    })
  }

  /* Persist on a short delay: renaming and dragging fire many tiny edits. */
  let saveTimer: number | undefined
  watch(
    [customIcons, customCategories, customLibraries, activeLibraryId],
    () => {
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(writeStore, 250)
    },
    { deep: true },
  )

  /* Prune once more after the watcher exists, then flush, so a stale empty
     category disappears from storage as well as from memory. */
  pruneEmptyCategories()
  writeStore()

  return {
    query,
    activeAnchor,
    jumpAt,
    selectedName,
    selectedIcon,
    customIcons,
    customCategories,
    customLibraries,
    libraries,
    activeLibrary,
    activeLibraryId,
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
    resetFilters,
    iconsOf,
    setActiveLibrary,
    createLibrary,
    renameLibrary,
    isNameTaken,
    ensureCategory,
    createCategory,
    renameCategory,
    deleteCategory,
    addCustomIcon,
    updateCustomIcon,
    markIconsSeen,
    pruneEmptyLibraries,
    renameCustomIcon,
    deleteCustomIcon,
    deleteLibrary,
  }
})




