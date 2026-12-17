import type { IconNode } from 'lucide'

/** How the glyph is painted: Lucide's line set or a filled vector. */
export type IconPaint = 'stroke' | 'fill'

/** A paint channel that exists on the icon ("deleted" = enabled false). */
export type IconChannel = 'fill' | 'stroke'

/**
 * A library is the top level of the catalogue: the shipped Lucide set, the
 * default "Custom" bucket, or a library the user created. Categories and icons
 * both belong to exactly one library.
 */
export type LibraryId = 'lucide' | 'custom' | `lib:${string}`

export type IconLibrary = {
  id: LibraryId
  label: string
  /** The two shipped libraries cannot be renamed or removed. */
  builtin: boolean
  createdAt: number
}

/** User-created buckets live alongside the shipped categories. */
export type CustomCategoryId = `custom:${string}`

export type CustomCategory = {
  id: CustomCategoryId
  label: string
  libraryId: LibraryId
  createdAt: number
}

/** Where an imported icon came from, shown on the review page and later. */
export type CustomIconSource = {
  fileName: string | null
  viewBox: string
  elements: number
  strokeWidth: number | null
  bytes: number
}

export type CustomIconMeta = {
  paint: IconPaint
  /** Paint channels: enabled = exists, visible = eye toggle. Absent = legacy, derived from paint. */
  fillEnabled?: boolean
  fillVisible?: boolean
  strokeEnabled?: boolean
  strokeVisible?: boolean
  /** Fill / stroke colours chosen in the editor; absent = app setting. */
  fillColor?: string
  strokeColor?: string
  /** 0–1 opacity applied to the fill / stroke channel; absent = 1. */
  fillOpacity?: number
  strokeOpacity?: number
  /** Stroke width chosen in the editor; absent = app setting. */
  strokeWidth?: number
  /** `null` = no sub-category: the icon lives directly under the library's All. */
  categoryId: CustomCategoryId | null
  libraryId: LibraryId
  createdAt: number
  /** True until the library page has shown the tile once. */
  isNew?: boolean
  source: CustomIconSource
}

export type LibraryIcon = {
  name: string
  nodes: IconNode
  aliases: string[]
  searchText: string
  /** Present only on icons the user imported. */
  custom?: CustomIconMeta
}

/** Anything the sidebar can jump to: a shipped category or a custom one. */
export type AnchorId = 'all' | string


