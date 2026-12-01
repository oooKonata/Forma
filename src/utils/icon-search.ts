import type { LibraryIcon } from '@/types/icon'

const rankMatch = (icon: LibraryIcon, query: string) => {
  if (icon.name === query) return 0
  if (icon.name.startsWith(query)) return 1
  if (icon.aliases.some((alias) => alias === query)) return 2
  if (icon.name.split('-').includes(query)) return 3
  if (icon.name.includes(query)) return 4
  return 5
}

export const searchIcons = (icons: LibraryIcon[], rawQuery: string) => {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return icons

  const tokens = query.split(/\s+/).filter(Boolean)

  return icons
    .filter((icon) => tokens.every((token) => icon.searchText.includes(token)))
    .sort((a, b) => rankMatch(a, query) - rankMatch(b, query))
}
