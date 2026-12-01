import { icons } from 'lucide'
import type { IconNode } from 'lucide'
import { ICON_INDEX } from '@/data/icon-index'
import type { LibraryIcon } from '@/types/icon'

const FEATURED = [
  'house',
  'search',
  'user',
  'settings',
  'heart',
  'star',
  'mail',
  'bell',
  'calendar',
  'camera',
  'image',
  'folder',
  'file',
  'download',
  'upload',
  'copy',
  'trash',
  'pen-line',
  'plus',
  'arrow-right',
  'arrow-up-right',
  'chevron-right',
  'check',
  'x',
  'menu',
  'ellipsis',
  'globe',
  'map-pin',
  'sun',
  'moon',
  'cloud',
  'zap',
  'lock',
  'eye',
  'message-circle',
  'send',
  'play',
  'pause',
  'music',
  'volume-2',
  'wifi',
  'battery',
  'clock',
  'bookmark',
  'share-2',
  'link',
  'code',
  'terminal',
  'database',
  'server',
  'cpu',
  'smartphone',
  'laptop',
  'monitor',
  'mouse-pointer',
  'keyboard',
  'headphones',
  'mic',
  'video',
  'shopping-bag',
  'credit-card',
  'wallet',
  'gift',
  'coffee',
  'leaf',
  'flower-2',
  'trees',
  'plane',
  'car',
  'bike',
  'train-front',
  'anchor',
  'compass',
  'umbrella',
  'flame',
  'droplet',
  'wind',
  'snowflake',
  'ruler',
  'palette',
  'sparkles',
  'wand-sparkles',
] as const

type ShapeGroup = {
  name: string
  aliases: Set<string>
  nodes: IconNode
}

const iconMap = icons as unknown as Record<string, IconNode>

const buildIconLibrary = (): LibraryIcon[] => {
  const groups = new Map<string, ShapeGroup>()

  for (const [name, exportName, aliases] of ICON_INDEX) {
    const nodes = iconMap[exportName]
    if (!nodes) continue

    const shape = JSON.stringify(nodes)
    const existing = groups.get(shape)

    if (existing) {
      existing.aliases.add(name)
      for (const alias of aliases) existing.aliases.add(alias)
      continue
    }

    groups.set(shape, {
      name,
      aliases: new Set(aliases),
      nodes,
    })
  }

  const library = Array.from(groups.values())
    .map(({ name, aliases, nodes }) => {
      aliases.delete(name)
      const allNames = [name, ...aliases]

      return {
        name,
        nodes,
        aliases: [...aliases],
        searchText: allNames.join(' '),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))

  const byAnyName = new Map<string, LibraryIcon>()
  for (const icon of library) {
    for (const name of [icon.name, ...icon.aliases]) {
      if (!byAnyName.has(name)) byAnyName.set(name, icon)
    }
  }

  const seen = new Set<string>()
  const featured: LibraryIcon[] = []

  for (const name of FEATURED) {
    const icon = byAnyName.get(name)

    if (icon && !seen.has(icon.name)) {
      featured.push(icon)
      seen.add(icon.name)
    }
  }

  return [...featured, ...library.filter((icon) => !seen.has(icon.name))]
}

export const ICON_LIBRARY = buildIconLibrary()
export const ICON_TOTAL = ICON_LIBRARY.length
