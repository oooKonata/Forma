import type { EditorElement } from '@/types/editor'
import type { IconPaint } from '@/types/icon'
import {
  readElementStyle,
  styleAttributes,
  substituteCurrentColor,
  type StyleDefaults,
} from '@/utils/element-style'
import {
  RADII_DATA_ATTR,
  RECT_DATA_ATTR,
  rectDataAttributes,
  rectFromData,
  rectHasUniformRadii,
  rectRadii,
  rectToCommands,
  uniformRadii,
} from '@/utils/rect-path'
import {
  applyCornerRadii,
  commandsToD,
  formatNumber,
  parsePath,
} from '@/utils/svg-path'

let seeded = 0

export function createElementId(prefix = 'e'): string {
  seeded += 1
  return `${prefix}${Date.now().toString(36)}${seeded}`
}

const num = formatNumber

export interface ElementMarkupOptions {
  defaults?: StyleDefaults
  /** Concrete colour currentColor tokens resolve to in exported markup. */
  color?: string
  /** Per-channel colours; `currentColor` fill tokens resolve to fillColor. */
  fillColor?: string
  strokeColor?: string
}

const markup = (tag: string, attrs: Record<string, string>): string => {
  const parts = Object.entries(attrs)
    .filter(([, value]) => value !== '')
    .map(([key, value]) => `${key}="${value}"`)
  return `<${tag} ${parts.join(' ')} />`
}

/** SVG markup for one element, shared by the canvas and the export panel. */
export function elementToMarkup(
  element: EditorElement,
  options: ElementMarkupOptions = {},
): string {
  const defaults = options.defaults ?? { paint: 'stroke' as IconPaint, strokeWidth: 2 }
  const fallback = options.color ?? 'currentColor'
  const fillColor = options.fillColor ?? fallback
  const strokeColor = options.strokeColor ?? fallback
  const style = styleAttributes(element.style, defaults)
  for (const key of ['fill', 'stroke']) {
    const raw = style[key]
    if (raw === undefined) continue
    style[key] = substituteCurrentColor(
      raw,
      key === 'fill' ? fillColor : strokeColor,
    )
  }

  switch (element.kind) {
    case 'path': {
      const d = commandsToD(
        applyCornerRadii(element.commands, element.cornerRadii),
      )
      return markup('path', {
        d,
        ...(element.fillRule === 'evenodd' ? { 'fill-rule': 'evenodd' } : {}),
        ...style,
      })
    }
    case 'circle':
      return markup('circle', {
        cx: num(element.cx),
        cy: num(element.cy),
        r: num(element.r),
        ...style,
      })
    case 'rect': {
      const radii = rectRadii(element)
      if (rectHasUniformRadii(element)) {
        const rx = radii[0]
        return markup('rect', {
          x: num(element.x),
          y: num(element.y),
          width: num(element.width),
          height: num(element.height),
          ...(rx ? { rx: num(rx) } : {}),
          ...style,
        })
      }
      const attrs = rectDataAttributes(element)
      return markup('path', {
        d: commandsToD(rectToCommands(element)),
        [RECT_DATA_ATTR]: attrs[RECT_DATA_ATTR],
        [RADII_DATA_ATTR]: attrs[RADII_DATA_ATTR] ?? '',
        ...style,
      })
    }
    case 'line':
      return markup('line', {
        x1: num(element.x1),
        y1: num(element.y1),
        x2: num(element.x2),
        y2: num(element.y2),
        ...style,
      })
    default:
      return ''
  }
}

export interface SvgExportOptions {
  paint?: IconPaint
  fillColor?: string
  strokeColor?: string
  fillOpacity?: number
  strokeOpacity?: number
  fillActive?: boolean
  strokeActive?: boolean
}

export function elementsToSvg(
  elements: EditorElement[],
  strokeWidth: number,
  options: SvgExportOptions = {},
): string {
  const paint = options.paint ?? 'stroke'
  const fillColor = options.fillColor ?? 'currentColor'
  const strokeColor = options.strokeColor ?? 'currentColor'
  const fillOpacity = options.fillOpacity ?? 1
  const strokeOpacity = options.strokeOpacity ?? 1
  const fillActive = options.fillActive ?? paint === 'fill'
  const strokeActive = options.strokeActive ?? paint !== 'fill'
  const defaults: StyleDefaults = {
    paint,
    strokeWidth,
    fillOpacity,
    strokeOpacity,
    fillActive,
    strokeActive,
  }
  const body = elements
    .map(
      (element) =>
        `  ${elementToMarkup(element, { defaults, fillColor, strokeColor })}`,
    )
    .join('\n')

  return [
    '<svg',
    '  xmlns="http://www.w3.org/2000/svg"',
    '  width="24"',
    '  height="24"',
    '  viewBox="0 0 24 24"',
    `  fill="${fillActive ? fillColor : 'none'}"`,
    `  stroke="${strokeActive ? strokeColor : 'none'}"`,
    ...(strokeActive
      ? [
          `  stroke-width="${num(strokeWidth)}"`,
          ...(strokeOpacity !== 1
            ? [`  stroke-opacity="${num(strokeOpacity)}"`]
            : []),
          '  stroke-linecap="round"',
          '  stroke-linejoin="round"',
        ]
      : []),
    ...(fillActive && fillOpacity !== 1
      ? [`  fill-opacity="${num(fillOpacity)}"`]
      : []),
    '>',
    body,
    '</svg>',
  ].join('\n')
}

const attr = (element: Element, name: string, fallback = 0): number => {
  const raw = element.getAttribute(name)
  if (raw === null) return fallback
  const value = Number.parseFloat(raw)
  return Number.isFinite(value) ? value : fallback
}

/** Converts a polyline/polygon point list into path commands. */
function pointsToCommands(
  raw: string | null,
  close: boolean,
): ReturnType<typeof parsePath> {
  const numbers = (raw ?? '')
    .match(/-?\d*\.?\d+(?:[eE][-+]?\d+)?/g)
    ?.map(Number) ?? []

  const commands: ReturnType<typeof parsePath> = []
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    commands.push({
      type: i === 0 ? 'M' : 'L',
      params: [numbers[i] ?? 0, numbers[i + 1] ?? 0],
    })
  }
  if (close && commands.length) commands.push({ type: 'Z', params: [] })
  return commands
}

export interface ParsedDocument {
  elements: EditorElement[]
  error: string | null
}

/** Reads a lucide-shaped SVG document into editable elements. */
export function parseSvgDocument(text: string): ParsedDocument {
  const parser = new DOMParser()
  const document = parser.parseFromString(text.trim(), 'image/svg+xml')
  const root = document.querySelector('svg')

  if (!root) {
    return { elements: [], error: 'No <svg> root found in that markup.' }
  }
  if (document.querySelector('parsererror')) {
    return { elements: [], error: 'That SVG could not be parsed.' }
  }
  if (document.querySelectorAll('parsererror').length) {
    return { elements: [], error: 'That SVG could not be parsed.' }
  }

  const elements: EditorElement[] = []

  root.querySelectorAll('path, circle, rect, line, polyline, polygon').forEach(
    (node) => {
      const tag = node.tagName.toLowerCase()
      const id = createElementId()
      const style = readElementStyle({
        fill: node.getAttribute('fill') ?? undefined,
        stroke: node.getAttribute('stroke') ?? undefined,
        'stroke-width': node.getAttribute('stroke-width') ?? undefined,
        'stroke-linecap': node.getAttribute('stroke-linecap') ?? undefined,
        'stroke-linejoin': node.getAttribute('stroke-linejoin') ?? undefined,
        'stroke-dasharray': node.getAttribute('stroke-dasharray') ?? undefined,
        opacity: node.getAttribute('opacity') ?? undefined,
        'stroke-opacity': node.getAttribute('stroke-opacity') ?? undefined,
        'fill-opacity': node.getAttribute('fill-opacity') ?? undefined,
      })
      const styleExtra = style ? { style } : {}

      if (tag === 'path') {
        const rect = rectFromData(
          node.getAttribute(RECT_DATA_ATTR),
          node.getAttribute(RADII_DATA_ATTR),
        )
        if (rect) {
          elements.push({ id, kind: 'rect', ...rect, ...styleExtra })
          return
        }
        const commands = parsePath(node.getAttribute('d') ?? '')
        if (commands.length) elements.push({ id, kind: 'path', commands, ...styleExtra })
        return
      }

      if (tag === 'circle') {
        elements.push({
          id,
          kind: 'circle',
          cx: attr(node, 'cx'),
          cy: attr(node, 'cy'),
          r: attr(node, 'r', 1),
          ...styleExtra,
        })
        return
      }

      if (tag === 'rect') {
        elements.push({
          id,
          kind: 'rect',
          x: attr(node, 'x'),
          y: attr(node, 'y'),
          width: attr(node, 'width', 1),
          height: attr(node, 'height', 1),
          radii: uniformRadii(attr(node, 'rx', attr(node, 'ry'))),
          ...styleExtra,
        })
        return
      }

      if (tag === 'line') {
        elements.push({
          id,
          kind: 'line',
          x1: attr(node, 'x1'),
          y1: attr(node, 'y1'),
          x2: attr(node, 'x2'),
          y2: attr(node, 'y2'),
          ...styleExtra,
        })
        return
      }

      const commands = pointsToCommands(
        node.getAttribute('points'),
        tag === 'polygon',
      )
      if (commands.length) elements.push({ id, kind: 'path', commands, ...styleExtra })
    },
  )

  if (!elements.length) {
    return {
      elements: [],
      error: 'No drawable elements (path, circle, rect, line) found.',
    }
  }

  return { elements, error: null }
}
