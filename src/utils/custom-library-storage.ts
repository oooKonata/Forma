import type { IconNode } from 'lucide'
import type {
  CustomCategory,
  CustomCategoryId,
  CustomIconSource,
  IconLibrary,
  IconPaint,
  LibraryId,
} from '@/types/icon'

/**
 * Imported icons are files the user made, so they live in localStorage rather
 * than in the bundle. One versioned key keeps the shape of the payload honest;
 * anything that fails validation is dropped instead of crashing the library.
 */

export const CUSTOM_LIBRARY_KEY = 'forma.customLibrary.v2'
const LEGACY_KEY = 'forma.customLibrary.v1'

const MAX_BYTES = 4 * 1024 * 1024

export type StoredCustomIcon = {
  name: string
  nodes: IconNode
  aliases: string[]
  paint: IconPaint
  /** Paint channels: enabled = exists, visible = eye toggle. Absent = legacy. */
  fillEnabled?: boolean
  fillVisible?: boolean
  strokeEnabled?: boolean
  strokeVisible?: boolean
  /** Per-icon paint overrides; absent = fall back to the app settings. */
  fillColor?: string
  strokeColor?: string
  /** 0–1 channel opacities; absent = 1. */
  fillOpacity?: number
  strokeOpacity?: number
  strokeWidth?: number
  /** `null` = the icon sits directly under the library's All, not in a category. */
  categoryId: CustomCategoryId | null
  libraryId: LibraryId
  createdAt: number
  isNew?: boolean
  source: CustomIconSource
}

export type StoredCustomLibrary = {
  libraries: IconLibrary[]
  categories: CustomCategory[]
  icons: StoredCustomIcon[]
  activeLibraryId: LibraryId
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNodeArray = (value: unknown): value is IconNode =>
  Array.isArray(value) &&
  value.every(
    (entry) =>
      Array.isArray(entry) &&
      entry.length === 2 &&
      typeof entry[0] === 'string' &&
      isRecord(entry[1]),
  )

const isPaint = (value: unknown): value is IconPaint =>
  value === 'stroke' || value === 'fill'

const readColor = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() && value.length <= 64
    ? value.trim()
    : undefined

const readStrokeWidth = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 24
    ? value
    : undefined

const readOpacity = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : undefined

const isSource = (value: unknown): value is CustomIconSource =>
  isRecord(value) &&
  typeof value.viewBox === 'string' &&
  typeof value.elements === 'number' &&
  typeof value.bytes === 'number'

export const isLibraryId = (value: unknown): value is LibraryId =>
  typeof value === 'string' &&
  (value === 'lucide' || value === 'custom' || value.startsWith('lib:'))

const emptyLibrary = (): StoredCustomLibrary => ({
  libraries: [],
  categories: [],
  icons: [],
  activeLibraryId: 'lucide',
})

const readLibraries = (value: unknown): IconLibrary[] => {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const libraries: IconLibrary[] = []

  for (const entry of value) {
    if (!isRecord(entry)) continue
    if (!isLibraryId(entry.id) || !entry.id.startsWith('lib:')) continue
    if (typeof entry.label !== 'string' || !entry.label.trim()) continue
    if (seen.has(entry.id)) continue
    seen.add(entry.id)
    libraries.push({
      id: entry.id,
      label: entry.label.trim().slice(0, 24),
      builtin: false,
      createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : Date.now(),
    })
  }

  return libraries
}

const readCategories = (
  value: unknown,
  libraries: IconLibrary[],
): CustomCategory[] => {
  if (!Array.isArray(value)) return []
  // Every library can own custom categories, including Lucide, which users may
  // extend with their own icons.
  const knownLibraries = new Set<string>([
    'lucide',
    'custom',
    ...libraries.map((item) => item.id),
  ])
  const seen = new Set<string>()
  const categories: CustomCategory[] = []

  for (const entry of value) {
    if (!isRecord(entry)) continue
    if (typeof entry.id !== 'string' || !entry.id.startsWith('custom:')) continue
    if (typeof entry.label !== 'string' || !entry.label.trim()) continue
    if (seen.has(entry.id)) continue
    const storeLibrary = isLibraryId(entry.libraryId) && knownLibraries.has(entry.libraryId)
      ? entry.libraryId
      : 'custom'
    seen.add(entry.id)
    categories.push({
      id: entry.id as CustomCategoryId,
      label: entry.label.trim(),
      libraryId: storeLibrary,
      createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : Date.now(),
    })
  }

  return categories
}

const readIcons = (
  value: unknown,
  categories: CustomCategory[],
): StoredCustomIcon[] => {
  if (!Array.isArray(value)) return []
  const byId = new Map(categories.map((category) => [category.id, category]))
  const fallback = categories[0]
  const icons: StoredCustomIcon[] = []

  for (const entry of value) {
    if (!isRecord(entry)) continue
    if (typeof entry.name !== 'string' || !entry.name.trim()) continue
    if (!isNodeArray(entry.nodes) || !entry.nodes.length) continue

    const requested = typeof entry.categoryId === 'string' ? entry.categoryId : null
    // A missing category id is meaningful: the icon belongs to All only.
    const category = requested
      ? byId.get(requested as CustomCategoryId) ?? fallback
      : null
    const libraryId = category?.libraryId
      ?? (isLibraryId(entry.libraryId) ? entry.libraryId : 'custom')

    icons.push({
      name: entry.name,
      nodes: entry.nodes,
      aliases: Array.isArray(entry.aliases)
        ? entry.aliases.filter((alias): alias is string => typeof alias === 'string')
        : [],
      paint: isPaint(entry.paint) ? entry.paint : 'stroke',
      ...(typeof entry.fillEnabled === 'boolean' ? { fillEnabled: entry.fillEnabled } : {}),
      ...(typeof entry.fillVisible === 'boolean' ? { fillVisible: entry.fillVisible } : {}),
      ...(typeof entry.strokeEnabled === 'boolean' ? { strokeEnabled: entry.strokeEnabled } : {}),
      ...(typeof entry.strokeVisible === 'boolean' ? { strokeVisible: entry.strokeVisible } : {}),
      // Older builds stored one `color` for both channels; split it on load.
      ...(readColor(entry.fillColor) ?? readColor(entry.color)
        ? { fillColor: readColor(entry.fillColor) ?? readColor(entry.color) }
        : {}),
      ...(readColor(entry.strokeColor) ?? readColor(entry.color)
        ? { strokeColor: readColor(entry.strokeColor) ?? readColor(entry.color) }
        : {}),
      ...(readOpacity(entry.fillOpacity) !== undefined
        ? { fillOpacity: readOpacity(entry.fillOpacity) }
        : {}),
      ...(readOpacity(entry.strokeOpacity) !== undefined
        ? { strokeOpacity: readOpacity(entry.strokeOpacity) }
        : {}),
      ...(readStrokeWidth(entry.strokeWidth) !== undefined
        ? { strokeWidth: readStrokeWidth(entry.strokeWidth) }
        : {}),
      categoryId: category?.id ?? null,
      libraryId,
      createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : Date.now(),
      isNew: entry.isNew === true,
      source: isSource(entry.source)
        ? entry.source
        : {
            fileName: null,
            viewBox: '0 0 24 24',
            elements: entry.nodes.length,
            strokeWidth: null,
            bytes: 0,
          },
    })
  }

  return icons
}

const parseDocument = (parsed: unknown): StoredCustomLibrary => {
  const libraries = readLibraries(isRecord(parsed) ? parsed.libraries : null)
  const categories = readCategories(
    isRecord(parsed) ? parsed.categories : null,
    libraries,
  )
  const icons = readIcons(isRecord(parsed) ? parsed.icons : null, categories)
  const requested = isRecord(parsed) && isLibraryId(parsed.activeLibraryId)
    ? parsed.activeLibraryId
    : 'lucide'
  const activeLibraryId: LibraryId =
    requested === 'lucide' ||
    requested === 'custom' ||
    libraries.some((item) => item.id === requested)
      ? requested
      : 'lucide'

  return { libraries, categories, icons, activeLibraryId }
}

const readKey = (key: string): unknown => {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(key)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export const loadCustomLibrary = (): StoredCustomLibrary => {
  const current = readKey(CUSTOM_LIBRARY_KEY)
  if (current !== null) return parseDocument(current)

  const legacy = readKey(LEGACY_KEY)
  if (legacy === null) return emptyLibrary()

  const migrated = parseDocument(legacy)
  return {
    ...migrated,
    // v1 had no libraries: everything sat in the default Custom bucket.
    categories: migrated.categories.map((category) => ({
      ...category,
      libraryId: 'custom' as LibraryId,
    })),
    icons: migrated.icons.map((icon) => ({
      ...icon,
      libraryId: 'custom' as LibraryId,
    })),
  }
}

export type SaveResult = { ok: true } | { ok: false; error: string }

export const saveCustomLibrary = (library: StoredCustomLibrary): SaveResult => {
  try {
    const payload = JSON.stringify(library)
    if (new TextEncoder().encode(payload).length > MAX_BYTES) {
      return { ok: false, error: 'Custom icons exceed the 4 MB browser storage budget.' }
    }
    window.localStorage.setItem(CUSTOM_LIBRARY_KEY, payload)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Browser storage is full or unavailable.' }
  }
}

