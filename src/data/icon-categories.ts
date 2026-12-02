import { ICON_CATEGORY_MAP } from './icon-category-map'

/**
 * Lucide's own catalogue categories (lucide.dev/icons/categories), in the same
 * order the site lists them. An icon can belong to several categories: the
 * grid shows it in each one, exactly like lucide.dev does.
 */
export type CategoryId =
  | 'all'
  | 'accessibility'
  | 'account'
  | 'ai'
  | 'animals'
  | 'arrows'
  | 'buildings'
  | 'charts'
  | 'communication'
  | 'connectivity'
  | 'cursors'
  | 'design'
  | 'development'
  | 'devices'
  | 'education'
  | 'emoji'
  | 'files'
  | 'finance'
  | 'food-beverage'
  | 'gaming'
  | 'home'
  | 'layout'
  | 'letters-digits'
  | 'logistics'
  | 'mail'
  | 'math'
  | 'medical'
  | 'multimedia'
  | 'nature'
  | 'navigation'
  | 'notifications'
  | 'people'
  | 'photography'
  | 'science'
  | 'security'
  | 'shapes'
  | 'shopping'
  | 'social'
  | 'sports'
  | 'sustainability'
  | 'text'
  | 'time'
  | 'tools'
  | 'transportation'
  | 'travel'
  | 'weather'

export type IconCategory = {
  id: CategoryId
  label: string
}

export const ICON_CATEGORIES: readonly IconCategory[] = [
  { id: 'all', label: 'All' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'account', label: 'Accounts & access' },
  { id: 'ai', label: 'AI' },
  { id: 'animals', label: 'Animals' },
  { id: 'arrows', label: 'Arrows' },
  { id: 'buildings', label: 'Buildings' },
  { id: 'charts', label: 'Charts' },
  { id: 'communication', label: 'Communication' },
  { id: 'connectivity', label: 'Connectivity' },
  { id: 'cursors', label: 'Cursors' },
  { id: 'design', label: 'Design' },
  { id: 'development', label: 'Coding & development' },
  { id: 'devices', label: 'Devices' },
  { id: 'education', label: 'Education' },
  { id: 'emoji', label: 'Emoji' },
  { id: 'files', label: 'File icons' },
  { id: 'finance', label: 'Finance' },
  { id: 'food-beverage', label: 'Food & beverage' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'home', label: 'Home' },
  { id: 'layout', label: 'Layout' },
  { id: 'letters-digits', label: 'Letters & digits' },
  { id: 'logistics', label: 'Logistics' },
  { id: 'mail', label: 'Mail' },
  { id: 'math', label: 'Mathematics' },
  { id: 'medical', label: 'Medical' },
  { id: 'multimedia', label: 'Multimedia' },
  { id: 'nature', label: 'Nature' },
  { id: 'navigation', label: 'Navigation & places' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'people', label: 'People' },
  { id: 'photography', label: 'Photography' },
  { id: 'science', label: 'Science' },
  { id: 'security', label: 'Security' },
  { id: 'shapes', label: 'Shapes' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'social', label: 'Social' },
  { id: 'sports', label: 'Sports' },
  { id: 'sustainability', label: 'Sustainability' },
  { id: 'text', label: 'Text formatting' },
  { id: 'time', label: 'Time & calendar' },
  { id: 'tools', label: 'Tools' },
  { id: 'transportation', label: 'Transportation' },
  { id: 'travel', label: 'Travel' },
  { id: 'weather', label: 'Weather' },
]

const KNOWN_CATEGORY_IDS = new Set<string>(ICON_CATEGORIES.map(({ id }) => id))

const CATEGORY_LABELS = new Map<CategoryId, string>(
  ICON_CATEGORIES.map(({ id, label }) => [id, label]),
)

/**
 * Slugs that Lucide's catalogue no longer lists (renamed or merged since the
 * pinned lucide version). They keep a hand-picked category so nothing is
 * orphaned from the grouped view.
 */
const LEGACY_CATEGORIES: Readonly<Record<string, readonly CategoryId[]>> = {
  'navigation-2': ['navigation'],
  'navigation-2-off': ['navigation'],
  'square-split-horizontal': ['layout'],
  'square-split-vertical': ['layout'],
}

const resolveCategories = (name: string): readonly CategoryId[] => {
  const fromMap = ICON_CATEGORY_MAP[name]

  if (fromMap) {
    const known = fromMap.filter((id): id is CategoryId =>
      KNOWN_CATEGORY_IDS.has(id),
    )
    if (known.length) return known
  }

  return LEGACY_CATEGORIES[name] ?? []
}

const membershipCache = new Map<string, readonly CategoryId[]>()

/** Every Lucide category an icon belongs to, primary first. */
export const getIconCategories = (name: string): readonly CategoryId[] => {
  const cached = membershipCache.get(name)
  if (cached) return cached

  const categories = resolveCategories(name)
  membershipCache.set(name, categories)
  return categories
}

/** Lucide's leading tag — what the preview panel shows. */
export const getIconCategory = (name: string): CategoryId | null =>
  getIconCategories(name)[0] ?? null

export const getCategoryLabel = (id: CategoryId): string =>
  CATEGORY_LABELS.get(id) ?? ''
