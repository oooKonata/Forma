import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const lucideRoot = join(root, 'node_modules', 'lucide')
const iconsDir = join(lucideRoot, 'dist', 'esm', 'icons')
const aliasesFile = join(lucideRoot, 'dist', 'esm', 'iconsAndAliases.mjs')
const lucidePackage = JSON.parse(
  readFileSync(join(lucideRoot, 'package.json'), 'utf8'),
)

const toKebabCase = (value) =>
  value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([A-Za-z])([0-9])/g, '$1-$2')
    .replace(/([0-9])([0-9])/g, '$1-$2')
    .toLowerCase()

const exportsBySlug = new Map()

for (const line of readFileSync(aliasesFile, 'utf8').split('\n')) {
  const match = line.match(
    /^export \{ default as (.+?) \} from '\.\/icons\/(.+)\.mjs';$/,
  )
  if (!match) continue

  const [, exportList, slug] = match
  const names = exportList
    .split(',')
    .map((entry) => entry.trim().replace(/^default as /, ''))
    .filter(Boolean)

  exportsBySlug.set(slug, names)
}

const slugs = readdirSync(iconsDir)
  .filter((file) => file.endsWith('.mjs'))
  .map((file) => file.replace(/\.mjs$/, ''))
  .sort((a, b) => a.localeCompare(b, 'en'))

const entries = slugs.map((slug) => {
  const names = exportsBySlug.get(slug) ?? []
  const exportName =
    names.find((name) => toKebabCase(name) === slug) ?? names[0] ?? ''
  const aliases = [...new Set(names.map(toKebabCase))].filter(
    (alias) => alias !== slug,
  )

  if (!exportName) throw new Error(`No export found for ${slug}`)

  return [slug, exportName, aliases]
})

const file = `// Generated from lucide ${lucidePackage.version}. Do not edit by hand.\n// Run \`node scripts/generate-icon-index.mjs\` after upgrading lucide.\n\nexport const LUCIDE_VERSION = '${lucidePackage.version}'\n\nexport const ICON_INDEX: ReadonlyArray<\n  readonly [slug: string, exportName: string, aliases: string[]]\n> = [\n${entries
  .map(
    ([slug, exportName, aliases]) =>
      `  ['${slug}', '${exportName}', ${JSON.stringify(aliases)}],`,
  )
  .join('\n')}\n]\n`

writeFileSync(join(root, 'src', 'data', 'icon-index.ts'), file)
console.log(`Wrote ${entries.length} icon entries from lucide ${lucidePackage.version}`)
