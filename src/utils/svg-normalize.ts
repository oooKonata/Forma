/**
 * One canonical SVG shape shared by copy, download and the export dialog.
 * The editor's internal nodes carry only paint/style/geometry; anything else
 * an importer left on an element (ids, classes, editor metadata, transforms)
 * is dropped here so every export path is deterministic.
 */

const ALLOWED_TAGS = new Set(['path', 'line', 'rect', 'circle'])
const PAINT_ATTRS = [
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'fill-opacity',
  'stroke-opacity',
  'opacity',
] as const
const CHILD_ATTRS = new Set<string>([...PAINT_ATTRS, 'fill-rule'])
const GEOMETRY_ATTRS: Record<string, readonly string[]> = {
  path: ['d'],
  line: ['x1', 'y1', 'x2', 'y2'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
  circle: ['cx', 'cy', 'r'],
}

export type NormalizedNode = { tag: string; attrs: Record<string, string> }

export type NormalizedSvg = {
  width: string
  height: string
  viewBox: string
  rootAttrs: Record<string, string>
  children: NormalizedNode[]
}

const escapeAttribute = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

const cleanAttrs = (node: Element, allowed: Iterable<string>): Record<string, string> => {
  const attrs: Record<string, string> = {}
  for (const name of allowed) {
    const value = node.getAttribute(name)
    if (value === null) continue
    const trimmed = value.trim()
    if (!trimmed) continue
    attrs[name] = trimmed
  }
  return attrs
}

/** Parses an SVG string into the whitelisted structure exported to users. */
export function parseSvgMarkup(svg: string): NormalizedSvg | null {
  if (typeof DOMParser === 'undefined') return null
  const document_ = new DOMParser().parseFromString(svg, 'image/svg+xml')
  if (document_.querySelector('parsererror')) return null
  const root = document_.documentElement
  if (!root || root.tagName.toLowerCase() !== 'svg') return null

  const children: NormalizedNode[] = []
  for (const node of Array.from(root.children)) {
    const tag = node.tagName.toLowerCase()
    const geometry = GEOMETRY_ATTRS[tag]
    if (!ALLOWED_TAGS.has(tag) || !geometry) continue
    const attrs = cleanAttrs(node, [...CHILD_ATTRS, ...geometry])
    if (tag === 'path' && !attrs.d) continue
    if (tag === 'rect' && (!attrs.width || !attrs.height)) continue
    children.push({ tag, attrs })
  }

  return {
    width: root.getAttribute('width')?.trim() || '24',
    height: root.getAttribute('height')?.trim() || '24',
    viewBox: root.getAttribute('viewBox')?.trim() || '0 0 24 24',
    rootAttrs: cleanAttrs(root, PAINT_ATTRS),
    children,
  }
}

/** Canonical SVG markup used by copy/download and the export dialog. */
export function normalizeSvgMarkup(svg: string): string {
  const parsed = parseSvgMarkup(svg)
  if (!parsed) {
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" />',
    ].join('\n')
  }

  const rootAttributes = [
    'xmlns="http://www.w3.org/2000/svg"',
    `width="${escapeAttribute(parsed.width)}"`,
    `height="${escapeAttribute(parsed.height)}"`,
    `viewBox="${escapeAttribute(parsed.viewBox)}"`,
    ...Object.entries(parsed.rootAttrs).map(
      ([key, value]) => `${key}="${escapeAttribute(value)}"`,
    ),
  ]
  const children = parsed.children.map(({ tag, attrs }) => {
    const serialized = Object.entries(attrs)
      .map(([key, value]) => `${key}="${escapeAttribute(value)}"`)
      .join(' ')
    return `  <${tag}${serialized ? ` ${serialized}` : ''} />`
  })

  return ['<svg', ...rootAttributes.map((line) => `  ${line}`), '>', ...children, '</svg>'].join('\n')
}
