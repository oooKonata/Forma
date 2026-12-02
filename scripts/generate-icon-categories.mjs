import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * Lucide publishes the category assignment used on lucide.dev as a plain
 * JSON map of icon slug -> category ids. The npm package does not ship it,
 * so the map is fetched once and committed as a generated TypeScript module.
 *
 * Run `node scripts/generate-icon-categories.mjs` after upgrading lucide.
 */

const root = resolve(import.meta.dirname, '..')
const API = 'https://lucide.dev/api/categories'

const lucidePackage = JSON.parse(
  readFileSync(join(root, 'node_modules', 'lucide', 'package.json'), 'utf8'),
)

const response = await fetch(API)

if (!response.ok) {
  throw new Error(`Failed to fetch ${API}: ${response.status}`)
}

/** @type {Record<string, string[]>} */
const categoriesBySlug = await response.json()
const slugs = Object.keys(categoriesBySlug).sort((a, b) =>
  a.localeCompare(b, 'en'),
)

const rows = slugs
  .map((slug) => {
    // Keep Lucide's own tag order: the first entry is the icon's primary
    // category, which the preview panel shows.
    const ids = [...new Set(categoriesBySlug[slug])]
    const value = ids.map((id) => `'${id}'`).join(', ')
    return `  '${slug}': [${value}],`
  })
  .join('\n')

const file = `// Generated from ${API} (lucide ${lucidePackage.version}). Do not edit by hand.
// Run \`node scripts/generate-icon-categories.mjs\` after upgrading lucide.

export const ICON_CATEGORY_MAP: Readonly<
  Record<string, readonly string[]>
> = {
${rows}
}
`

writeFileSync(join(root, 'src', 'data', 'icon-category-map.ts'), file)
console.log(
  `Wrote ${slugs.length} icon category entries for lucide ${lucidePackage.version}`,
)
