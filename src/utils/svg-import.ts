import type { IconNode } from 'lucide'
import type { ImportDraft, ImportResult, ImportWarning } from '@/types/import'
import type { IconPaint } from '@/types/icon'
import type { ElementStyle } from '@/types/editor'
import {
  defaultElementStyle,
  styleToAttrs,
  type StyleDefaults,
} from '@/utils/element-style'
import { commandsToD, parsePath } from '@/utils/svg-path'
import {
  applyPoint,
  arcToCubics,
  ellipseCubics,
  isAxisAligned,
  multiply,
  parseTransform,
  type Cubic,
  type Matrix,
} from '@/utils/svg-matrix'

/**
 * Turns arbitrary SVG markup (a file, a Figma "Copy as SVG" clipboard entry)
 * into Lucide-shaped nodes: 24×24 viewBox, geometry measured from the real
 * bounds and centred, colours stripped so the library's controls own them.
 */

const SVG_NS = 'http://www.w3.org/2000/svg'
const GEOMETRY = new Set([
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
])
const SKIPPED = new Set([
  'defs',
  'title',
  'desc',
  'metadata',
  'style',
  'script',
  'mask',
  'clippath',
  'lineargradient',
  'radialgradient',
  'filter',
  'pattern',
  'symbol',
  'marker',
])

/** Live area: 20 units of geometry inside the 24 viewBox. With the shared
 *  2-unit stroke the painted edge lands at 22, which is how Lucide sits. */
const INSET = 2
const TARGET = 24 - INSET * 2

type Segment = { type: 'M' | 'L' | 'C' | 'Z'; params: number[] }

type Projected =
  | { kind: 'path'; segments: Segment[]; fillRule: string | null }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | {
      kind: 'rect'
      x: number
      y: number
      width: number
      height: number
      rx: number
    }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }

type Inherited = {
  fill: string | null
  stroke: string | null
  fillRule: string | null
  strokeWidth: number | null
  strokeLinecap: string | null
  strokeLinejoin: string | null
  opacity: number
  strokeOpacity: number
  fillOpacity: number
}

type Shape = Projected & {
  fill: string | null
  stroke: string | null
  /** Effective stroke width in artwork units (element transform applied). */
  strokeWidth: number | null
  strokeLinecap: string | null
  strokeLinejoin: string | null
  /** Cumulative opacity, 0–1. */
  opacity: number
  strokeOpacity: number
  fillOpacity: number
  /** Overrides relative to the document defaults, filled in after normalizing. */
  style?: ElementStyle
}

type Bounds = { x: number; y: number; width: number; height: number }

const round = (value: number): number => {
  const rounded = Math.round(value * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

const num = (value: number): string => String(round(value))

const readStyle = (element: Element): Record<string, string> => {
  const style = element.getAttribute('style')
  if (!style) return {}

  const result: Record<string, string> = {}
  for (const entry of style.split(';')) {
    const index = entry.indexOf(':')
    if (index < 0) continue
    const key = entry.slice(0, index).trim().toLowerCase()
    const value = entry.slice(index + 1).trim()
    if (key && value) result[key] = value
  }
  return result
}

const attribute = (
  element: Element,
  name: string,
  inherited: string | null,
  style: Record<string, string>,
): string | null => {
  const own = element.getAttribute(name)
  if (own !== null && own !== '') return own
  if (style[name]) return style[name]
  return inherited
}

const isVisiblePaint = (value: string | null): value is string =>
  !!value && value !== 'none' && value !== 'transparent'

const parseWidth = (value: string | null): number | null => {
  if (value === null || value === '') return null
  const parsed = Number.parseFloat(String(value))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

const parseOpacity = (value: string | null, parent: number): number => {
  if (value === null || value === '') return parent
  const parsed = Number.parseFloat(String(value))
  if (!Number.isFinite(parsed)) return parent
  return parent * Math.min(1, Math.max(0, parsed))
}

const CAPS = new Set(['butt', 'round', 'square'])
const JOINS = new Set(['miter', 'round', 'bevel'])

const toAbsoluteSegments = (d: string): Segment[] => {
  const commands = parsePath(d)
  const segments: Segment[] = []
  let current: [number, number] = [0, 0]
  let start: [number, number] = [0, 0]

  for (const command of commands) {
    const p = command.params

    switch (command.type) {
      case 'M': {
        current = [p[0] ?? 0, p[1] ?? 0]
        start = current
        segments.push({ type: 'M', params: [...current] })
        break
      }
      case 'L': {
        current = [p[0] ?? 0, p[1] ?? 0]
        segments.push({ type: 'L', params: [...current] })
        break
      }
      case 'C': {
        current = [p[4] ?? 0, p[5] ?? 0]
        segments.push({ type: 'C', params: [...p] })
        break
      }
      case 'A': {
        const rx = p[0] ?? 0
        const ry = p[1] ?? 0
        const rotation = p[2] ?? 0
        const largeArc = (p[3] ?? 0) !== 0
        const sweep = (p[4] ?? 0) !== 0
        const x = p[5] ?? 0
        const y = p[6] ?? 0
        const cubics = arcToCubics(
          current[0],
          current[1],
          rx,
          ry,
          rotation,
          largeArc,
          sweep,
          x,
          y,
        )
        for (const cubic of cubics) {
          segments.push({
            type: 'C',
            params: [...cubic.c1, ...cubic.c2, ...cubic.end],
          })
        }
        current = [x, y]
        break
      }
      case 'Z': {
        segments.push({ type: 'Z', params: [] })
        current = start
        break
      }
      default:
        break
    }
  }

  return segments
}

const transformSegments = (segments: Segment[], matrix: Matrix): Segment[] =>
  segments.map((segment) => {
    if (segment.type === 'Z') return segment
    const p = segment.params
    if (segment.type === 'M' || segment.type === 'L') {
      const [x, y] = applyPoint(matrix, p[0] ?? 0, p[1] ?? 0)
      return { type: segment.type, params: [x, y] }
    }

    const c1 = applyPoint(matrix, p[0] ?? 0, p[1] ?? 0)
    const c2 = applyPoint(matrix, p[2] ?? 0, p[3] ?? 0)
    const end = applyPoint(matrix, p[4] ?? 0, p[5] ?? 0)
    return { type: 'C', params: [...c1, ...c2, ...end] }
  })

const cubicsToSegments = (cubics: Cubic[], start: [number, number]): Segment[] => [
  { type: 'M', params: [...start] },
  ...cubics.map<Segment>((cubic) => ({
    type: 'C',
    params: [...cubic.c1, ...cubic.c2, ...cubic.end],
  })),
]

const linePath = (
  points: [number, number][],
  close: boolean,
): Segment[] => {
  const segments: Segment[] = points.map((point, index) => ({
    type: index === 0 ? 'M' : 'L',
    params: [...point],
  }))
  if (close) segments.push({ type: 'Z', params: [] })
  return segments
}

const roundedRectSegments = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): Segment[] => {
  const r = Math.min(radius, width / 2, height / 2)
  const x2 = x + width
  const y2 = y + height

  if (r <= 0) {
    return linePath(
      [
        [x, y],
        [x2, y],
        [x2, y2],
        [x, y2],
      ],
      true,
    )
  }

  const handle = r * 0.5522847498307936
  return [
    { type: 'M', params: [x + r, y] },
    { type: 'L', params: [x2 - r, y] },
    {
      type: 'C',
      params: [x2 - r + handle, y, x2, y + r - handle, x2, y + r],
    },
    { type: 'L', params: [x2, y2 - r] },
    {
      type: 'C',
      params: [x2, y2 - r + handle, x2 - r + handle, y2, x2 - r, y2],
    },
    { type: 'L', params: [x + r, y2] },
    {
      type: 'C',
      params: [x + r - handle, y2, x, y2 - r + handle, x, y2 - r],
    },
    { type: 'L', params: [x, y + r] },
    {
      type: 'C',
      params: [x, y + r - handle, x + r - handle, y, x + r, y],
    },
    { type: 'Z', params: [] },
  ]
}

const numberAttribute = (element: Element, name: string, fallback = 0): number => {
  const value = element.getAttribute(name)
  if (value === null || value === '') return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** Projects one geometry element into user-unit space, transforms included. */
const projectElement = (
  element: Element,
  matrix: Matrix,
): Projected | null => {
  const tag = element.tagName.toLowerCase()
  const aligned = isAxisAligned(matrix)
  const scale = matrix[0]

  if (tag === 'path') {
    const d = element.getAttribute('d')
    if (!d) return null
    const segments = transformSegments(toAbsoluteSegments(d), matrix)
    return {
      kind: 'path',
      segments,
      fillRule: element.getAttribute('fill-rule') ?? element.getAttribute('clip-rule'),
    }
  }

  if (tag === 'circle') {
    const cx = numberAttribute(element, 'cx')
    const cy = numberAttribute(element, 'cy')
    const r = Math.abs(numberAttribute(element, 'r'))
    if (r === 0) return null
    if (aligned) {
      const [x, y] = applyPoint(matrix, cx, cy)
      return { kind: 'circle', cx: x, cy: y, r: r * scale }
    }
    const cubics = ellipseCubics(cx, cy, r, r)
    return {
      kind: 'path',
      segments: transformSegments(
        cubicsToSegments(cubics, [cx + r, cy]),
        matrix,
      ),
      fillRule: element.getAttribute('fill-rule'),
    }
  }

  if (tag === 'ellipse') {
    const cx = numberAttribute(element, 'cx')
    const cy = numberAttribute(element, 'cy')
    const rx = Math.abs(numberAttribute(element, 'rx'))
    const ry = Math.abs(numberAttribute(element, 'ry'))
    if (rx === 0 || ry === 0) return null
    if (aligned) {
      const [x, y] = applyPoint(matrix, cx, cy)
      return { kind: 'ellipse', cx: x, cy: y, rx: rx * scale, ry: ry * scale }
    }
    const cubics = ellipseCubics(cx, cy, rx, ry)
    return {
      kind: 'path',
      segments: transformSegments(
        cubicsToSegments(cubics, [cx + rx, cy]),
        matrix,
      ),
      fillRule: element.getAttribute('fill-rule'),
    }
  }

  if (tag === 'rect') {
    const x = numberAttribute(element, 'x')
    const y = numberAttribute(element, 'y')
    const width = numberAttribute(element, 'width')
    const height = numberAttribute(element, 'height')
    if (width <= 0 || height <= 0) return null
    const rx = numberAttribute(element, 'rx', numberAttribute(element, 'ry'))
    if (aligned) {
      const [px, py] = applyPoint(matrix, x, y)
      return {
        kind: 'rect',
        x: px,
        y: py,
        width: width * scale,
        height: height * scale,
        rx: rx * scale,
      }
    }
    return {
      kind: 'path',
      segments: transformSegments(
        roundedRectSegments(x, y, width, height, rx),
        matrix,
      ),
      fillRule: element.getAttribute('fill-rule'),
    }
  }

  if (tag === 'line') {
    const x1 = numberAttribute(element, 'x1')
    const y1 = numberAttribute(element, 'y1')
    const x2 = numberAttribute(element, 'x2')
    const y2 = numberAttribute(element, 'y2')
    if (aligned) {
      const [ax, ay] = applyPoint(matrix, x1, y1)
      const [bx, by] = applyPoint(matrix, x2, y2)
      return { kind: 'line', x1: ax, y1: ay, x2: bx, y2: by }
    }
    return {
      kind: 'path',
      segments: transformSegments(
        linePath(
          [
            [x1, y1],
            [x2, y2],
          ],
          false,
        ),
        matrix,
      ),
      fillRule: null,
    }
  }

  if (tag === 'polyline' || tag === 'polygon') {
    const raw = (element.getAttribute('points') ?? '').match(
      /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g,
    )
    if (!raw || raw.length < 4) return null
    const points: [number, number][] = []
    for (let index = 0; index + 1 < raw.length; index += 2) {
      points.push([Number(raw[index]), Number(raw[index + 1])])
    }
    return {
      kind: 'path',
      segments: transformSegments(
        linePath(points, tag === 'polygon'),
        matrix,
      ),
      fillRule: element.getAttribute('fill-rule'),
    }
  }

  return null
}

const measure = (shapes: Shape[], viewBox: string): Bounds | null => {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('width', '100')
  svg.setAttribute('height', '100')
  svg.setAttribute(
    'style',
    'position:absolute;left:-10000px;top:-10000px;width:100px;height:100px;overflow:visible;opacity:0;pointer-events:none',
  )

  for (const shape of shapes) svg.appendChild(toElement(shape))
  document.body.appendChild(svg)

  let left = Number.POSITIVE_INFINITY
  let top = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  let measured = 0

  for (const child of Array.from(svg.children)) {
    const graphics = child as SVGGraphicsElement
    let box: DOMRect
    try {
      box = graphics.getBBox()
    } catch {
      continue
    }
    if (!box) continue
    // A `<line>` (and any path that only runs along one axis, like "M12 5v14")
    // reports a flat box: zero width or zero height. It is still artwork, and it
    // is often the piece that reaches furthest — Lucide's "download" puts its
    // arrow shaft there. Dropping flat boxes from the union shrinks the measured
    // box on one axis only, so the glyph gets scaled and centred around the
    // wrong rectangle and the parts outside it are clipped by the stage.
    measured += 1
    left = Math.min(left, box.x)
    top = Math.min(top, box.y)
    right = Math.max(right, box.x + box.width)
    bottom = Math.max(bottom, box.y + box.height)
  }

  svg.remove()

  // Nothing measurable at all: report that rather than a 0 × 0 box. A box that is
  // flat on one axis is legitimate (a single horizontal rule) and still imports.
  if (measured === 0) return null

  return { x: left, y: top, width: right - left, height: bottom - top }
}

const toElement = (shape: Shape): SVGElement => {
  const element =
    shape.kind === 'path'
      ? document.createElementNS(SVG_NS, 'path')
      : document.createElementNS(SVG_NS, shape.kind)

  if (shape.kind === 'path') {
    element.setAttribute('d', commandsToD(
      shape.segments.map((segment) => ({
        type: segment.type,
        params: segment.params,
      })),
    ))
    if (shape.fillRule) element.setAttribute('fill-rule', shape.fillRule)
    return element
  }

  if (shape.kind === 'circle') {
    element.setAttribute('cx', num(shape.cx))
    element.setAttribute('cy', num(shape.cy))
    element.setAttribute('r', num(shape.r))
    return element
  }

  if (shape.kind === 'ellipse') {
    element.setAttribute('cx', num(shape.cx))
    element.setAttribute('cy', num(shape.cy))
    element.setAttribute('rx', num(shape.rx))
    element.setAttribute('ry', num(shape.ry))
    return element
  }

  if (shape.kind === 'rect') {
    element.setAttribute('x', num(shape.x))
    element.setAttribute('y', num(shape.y))
    element.setAttribute('width', num(shape.width))
    element.setAttribute('height', num(shape.height))
    if (shape.rx > 0) element.setAttribute('rx', num(shape.rx))
    return element
  }

  element.setAttribute('x1', num(shape.x1))
  element.setAttribute('y1', num(shape.y1))
  element.setAttribute('x2', num(shape.x2))
  element.setAttribute('y2', num(shape.y2))
  return element
}

const scaleShape = (shape: Shape, matrix: Matrix): Shape => {
  const scale = matrix[0]
  const strokeWidth =
    shape.strokeWidth !== null ? shape.strokeWidth * scale : null
  if (shape.kind === 'path') {
    return {
      ...shape,
      segments: transformSegments(shape.segments, matrix),
      strokeWidth,
    }
  }

  if (shape.kind === 'circle') {
    const [cx, cy] = applyPoint(matrix, shape.cx, shape.cy)
    return { ...shape, cx, cy, r: shape.r * scale, strokeWidth }
  }

  if (shape.kind === 'ellipse') {
    const [cx, cy] = applyPoint(matrix, shape.cx, shape.cy)
    return {
      ...shape,
      cx,
      cy,
      rx: shape.rx * scale,
      ry: shape.ry * scale,
      strokeWidth,
    }
  }

  if (shape.kind === 'rect') {
    const [x, y] = applyPoint(matrix, shape.x, shape.y)
    return {
      ...shape,
      x,
      y,
      width: shape.width * scale,
      height: shape.height * scale,
      rx: shape.rx * scale,
      strokeWidth,
    }
  }

  const [x1, y1] = applyPoint(matrix, shape.x1, shape.y1)
  const [x2, y2] = applyPoint(matrix, shape.x2, shape.y2)
  return { ...shape, x1, y1, x2, y2, strokeWidth }
}

const toNodes = (shapes: Shape[]): IconNode =>
  shapes.map((shape) => {
    const style = styleToAttrs(shape.style)
    if (shape.kind === 'path') {
      const d = commandsToD(
        shape.segments.map((segment) => ({
          type: segment.type,
          params: segment.params.map(round),
        })),
      )
      return [
        'path',
        {
          d,
          ...(shape.fillRule ? { 'fill-rule': shape.fillRule } : {}),
          ...style,
        },
      ] as IconNode[number]
    }

    if (shape.kind === 'circle') {
      return [
        'circle',
        { cx: num(shape.cx), cy: num(shape.cy), r: num(shape.r), ...style },
      ] as IconNode[number]
    }

    if (shape.kind === 'ellipse') {
      return [
        'ellipse',
        {
          cx: num(shape.cx),
          cy: num(shape.cy),
          rx: num(shape.rx),
          ry: num(shape.ry),
          ...style,
        },
      ] as IconNode[number]
    }

    if (shape.kind === 'rect') {
      return [
        'rect',
        {
          x: num(shape.x),
          y: num(shape.y),
          width: num(shape.width),
          height: num(shape.height),
          ...(shape.rx > 0 ? { rx: num(shape.rx) } : {}),
          ...style,
        },
      ] as IconNode[number]
    }

    return [
      'line',
      {
        x1: num(shape.x1),
        y1: num(shape.y1),
        x2: num(shape.x2),
        y2: num(shape.y2),
        ...style,
      },
    ] as IconNode[number]
  })

const slugify = (value: string): string => {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/\.svg$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return slug || 'imported-icon'
}

const countWarnings = (
  ignored: Map<string, number>,
  flags: Set<string>,
): ImportWarning[] => {
  const warnings: ImportWarning[] = []

  if (ignored.size) {
    const parts = Array.from(ignored.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([tag, count]) => `<${tag}> ×${count}`)
    warnings.push({
      code: 'ignored-element',
      message: `Ignored ${parts.join(', ')} — only vector geometry is kept.`,
    })
  }

  if (flags.has('gradient')) {
    warnings.push({
      code: 'gradient',
      message: 'Gradients and patterns were dropped; the icon uses the library colour.',
    })
  }

  if (flags.has('clip')) {
    warnings.push({
      code: 'clip',
      message: 'Clip paths and masks were flattened away — the visible shapes are kept.',
    })
  }

  if (flags.has('image')) {
    warnings.push({
      code: 'image',
      message: 'Raster images inside the SVG were dropped.',
    })
  }

  if (flags.has('nested-viewbox')) {
    warnings.push({
      code: 'nested-viewbox',
      message: 'A nested <svg> with its own viewBox was merged into the outer one.',
    })
  }

  if (flags.has('mixed-paint')) {
    warnings.push({
      code: 'mixed-paint',
      message: 'The artwork mixes fills and strokes; each shape keeps its own paint.',
    })
  }

  return warnings
}

export type ImportOptions = {
  fileName?: string | null
}

export const importSvg = (
  text: string,
  options: ImportOptions = {},
): ImportResult => {
  const markup = text.trim()
  if (!markup) return { ok: false, error: 'The file is empty.' }

  const document_ = new DOMParser().parseFromString(markup, 'image/svg+xml')
  if (document_.querySelector('parsererror')) {
    return { ok: false, error: 'This SVG could not be parsed.' }
  }

  const root =
    document_.documentElement?.tagName.toLowerCase() === 'svg'
      ? document_.documentElement
      : document_.querySelector('svg')

  if (!root) return { ok: false, error: 'No <svg> element found.' }

  const viewBox =
    root.getAttribute('viewBox')?.trim() ||
    `0 0 ${root.getAttribute('width') ?? 24} ${root.getAttribute('height') ?? 24}`

  const shapes: Shape[] = []
  const ignored = new Map<string, number>()
  const flags = new Set<string>()
  let hasFill = false
  let hasStroke = false
  let anyWidth: number | null = null
  let strokedWidth: number | null = null

  const walk = (
    element: Element,
    parentMatrix: Matrix,
    inherited: Inherited,
  ): void => {
    for (const child of Array.from(element.children)) {
      const tag = child.tagName.toLowerCase()

      if (SKIPPED.has(tag)) {
        if (tag === 'lineargradient' || tag === 'radialgradient') flags.add('gradient')
        if (tag === 'clippath' || tag === 'mask') flags.add('clip')
        ignored.set(tag, (ignored.get(tag) ?? 0) + 1)
        continue
      }

      if (child.getAttribute('display') === 'none') continue
      if (child.getAttribute('visibility') === 'hidden') continue
      if (child.getAttribute('clip-path') || child.getAttribute('mask')) flags.add('clip')
      if (tag === 'image') {
        flags.add('image')
        ignored.set(tag, (ignored.get(tag) ?? 0) + 1)
        continue
      }

      const style = readStyle(child)
      const ownMatrix = multiply(parentMatrix, parseTransform(child.getAttribute('transform')))
      const ownWidth = parseWidth(attribute(child, 'stroke-width', null, style))
      const paint: Inherited = {
        fill: attribute(child, 'fill', inherited.fill, style),
        stroke: attribute(child, 'stroke', inherited.stroke, style),
        fillRule: attribute(child, 'fill-rule', inherited.fillRule, style),
        strokeWidth: ownWidth ?? inherited.strokeWidth,
        strokeLinecap: attribute(child, 'stroke-linecap', inherited.strokeLinecap, style),
        strokeLinejoin: attribute(child, 'stroke-linejoin', inherited.strokeLinejoin, style),
        opacity: parseOpacity(
          attribute(child, 'opacity', null, style),
          inherited.opacity,
        ),
        strokeOpacity: parseOpacity(
          attribute(child, 'stroke-opacity', null, style),
          inherited.strokeOpacity,
        ),
        fillOpacity: parseOpacity(
          attribute(child, 'fill-opacity', null, style),
          inherited.fillOpacity,
        ),
      }

      if (tag === 'g' || tag === 'svg' || tag === 'a') {
        if (tag === 'svg' && child.getAttribute('viewBox')) flags.add('nested-viewbox')
        walk(child, ownMatrix, paint)
        continue
      }

      if (!GEOMETRY.has(tag)) {
        ignored.set(tag, (ignored.get(tag) ?? 0) + 1)
        continue
      }

      const projected = projectElement(child, ownMatrix)
      if (!projected) continue

      const fill = paint.fill
      const stroke = paint.stroke
      if (isVisiblePaint(fill)) hasFill = true
      if (isVisiblePaint(stroke)) hasStroke = true

      const determinant =
        ownMatrix[0] * ownMatrix[3] - ownMatrix[1] * ownMatrix[2]
      const strokeScale = Math.sqrt(Math.abs(determinant)) || 1
      const rawWidth = paint.strokeWidth ?? 1
      const effectiveWidth = rawWidth * strokeScale
      if (Number.isFinite(effectiveWidth) && effectiveWidth > 0) {
        anyWidth ??= effectiveWidth
        if (isVisiblePaint(stroke)) strokedWidth ??= effectiveWidth
      }

      const cap = (paint.strokeLinecap ?? 'butt').toLowerCase()
      const join = (paint.strokeLinejoin ?? 'miter').toLowerCase()

      shapes.push({
        ...projected,
        fill: isVisiblePaint(fill) ? fill.trim() : null,
        stroke: isVisiblePaint(stroke) ? stroke.trim() : null,
        strokeWidth: isVisiblePaint(stroke) ? effectiveWidth : null,
        strokeLinecap: CAPS.has(cap) ? cap : 'butt',
        strokeLinejoin: JOINS.has(join) ? join : 'miter',
        opacity: paint.opacity,
        strokeOpacity: paint.strokeOpacity,
        fillOpacity: paint.fillOpacity,
        ...(projected.kind === 'path' && paint.fillRule
          ? { fillRule: paint.fillRule }
          : {}),
      } as Shape)
    }
  }

  const rootStyle = readStyle(root)
  const rootStrokeWidth = parseWidth(
    attribute(root, 'stroke-width', null, rootStyle),
  )
  walk(
    root,
    parseTransform(root.getAttribute('transform')),
    {
      fill: attribute(root, 'fill', null, rootStyle),
      stroke: attribute(root, 'stroke', null, rootStyle),
      fillRule: attribute(root, 'fill-rule', null, rootStyle),
      strokeWidth: rootStrokeWidth,
      strokeLinecap: attribute(root, 'stroke-linecap', null, rootStyle),
      strokeLinejoin: attribute(root, 'stroke-linejoin', null, rootStyle),
      opacity: parseOpacity(attribute(root, 'opacity', null, rootStyle), 1),
      strokeOpacity: parseOpacity(
        attribute(root, 'stroke-opacity', null, rootStyle),
        1,
      ),
      fillOpacity: parseOpacity(attribute(root, 'fill-opacity', null, rootStyle), 1),
    },
  )

  if (!shapes.length) {
    return { ok: false, error: 'No drawable shapes found in this SVG.' }
  }

  const bounds = measure(shapes, viewBox)
  if (!bounds) {
    return { ok: false, error: 'The artwork is empty — nothing visible to import.' }
  }

  const span = Math.max(bounds.width, bounds.height)
  // A glyph with no span at all (a single dot, or one stroke that never moves)
  // has nothing to fill: 1:1 keeps it the size of the shared stroke instead of
  // scaling a zero-length shape up by the whole live area.
  const scale = span > 0 ? TARGET / span : 1
  const scaleMatrix: Matrix = [
    scale,
    0,
    0,
    scale,
    12 - (bounds.x + bounds.width / 2) * scale,
    12 - (bounds.y + bounds.height / 2) * scale,
  ]

  const normalized = shapes.map((shape) => scaleShape(shape, scaleMatrix))
  const paint: IconPaint = hasFill && !hasStroke ? 'fill' : 'stroke'
  if (hasFill && hasStroke) flags.add('mixed-paint')
  if (!hasFill && !hasStroke) flags.add('empty-fill')

  // One visible colour follows the icon colour; multi-colour artwork keeps its
  // literal paint values so the colours survive the round trip.
  const colours = new Set<string>()
  for (const shape of normalized) {
    if (shape.fill) colours.add(shape.fill.toLowerCase())
    if (shape.stroke) colours.add(shape.stroke.toLowerCase())
  }
  const singleColour = colours.size === 1 ? [...colours][0] ?? null : null
  const token = (value: string | null): string | null => {
    if (!value) return null
    if (singleColour && value.toLowerCase() === singleColour) return 'currentColor'
    return value
  }

  const docWidthRaw = rootStrokeWidth ?? strokedWidth ?? anyWidth
  const docStrokeWidth =
    docWidthRaw !== null ? round(docWidthRaw * scale) : null
  const styleDefaults: StyleDefaults = {
    paint,
    strokeWidth: docStrokeWidth ?? 2,
  }
  const base = defaultElementStyle(styleDefaults)

  for (const shape of normalized) {
    const style: ElementStyle = {}
    const fill = shape.fill ? token(shape.fill) ?? 'none' : 'none'
    const stroke = shape.stroke ? token(shape.stroke) ?? 'none' : 'none'
    if (fill !== base.fill) style.fill = fill
    if (stroke !== base.stroke) style.stroke = stroke
    const width = shape.strokeWidth ?? styleDefaults.strokeWidth
    if (
      shape.stroke &&
      Math.abs(width - styleDefaults.strokeWidth) > 0.0005
    ) {
      style.strokeWidth = round(width)
    }
    if (shape.stroke && shape.strokeLinecap && shape.strokeLinecap !== base.strokeLinecap) {
      style.strokeLinecap = shape.strokeLinecap as ElementStyle['strokeLinecap']
    }
    if (shape.stroke && shape.strokeLinejoin && shape.strokeLinejoin !== base.strokeLinejoin) {
      style.strokeLinejoin = shape.strokeLinejoin as ElementStyle['strokeLinejoin']
    }
    if (shape.opacity < 1 - 0.0005) {
      style.opacity = round(Math.min(1, Math.max(0, shape.opacity)))
    }
    if (shape.stroke && shape.strokeOpacity < 1 - 0.0005) {
      style.strokeOpacity = round(Math.min(1, Math.max(0, shape.strokeOpacity)))
    }
    if (shape.fill && shape.fillOpacity < 1 - 0.0005) {
      style.fillOpacity = round(Math.min(1, Math.max(0, shape.fillOpacity)))
    }
    shape.style = Object.keys(style).length ? style : undefined
  }

  const draft: ImportDraft = {
    nodes: toNodes(normalized),
    paint,
    suggestedName: slugify(options.fileName ?? 'imported-icon'),
    warnings: countWarnings(ignored, flags),
    source: {
      fileName: options.fileName ?? null,
      viewBox,
      elements: normalized.length,
      strokeWidth: docStrokeWidth,
      bytes: new TextEncoder().encode(markup).length,
    },
  }

  return { ok: true, draft }
}
