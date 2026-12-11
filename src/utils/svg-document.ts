import type { EditorElement } from '@/types/editor'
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

/** SVG markup for one element, shared by the canvas and the export panel. */
export function elementToMarkup(element: EditorElement): string {
  switch (element.kind) {
    case 'path': {
      const d = commandsToD(
        applyCornerRadii(element.commands, element.cornerRadii),
      )
      return `<path d="${d}"${element.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : ''} />`
    }
    case 'circle':
      return `<circle cx="${num(element.cx)}" cy="${num(element.cy)}" r="${num(element.r)}" />`
    case 'rect': {
      const radii = rectRadii(element)
      if (rectHasUniformRadii(element)) {
        const rx = radii[0]
        return `<rect x="${num(element.x)}" y="${num(element.y)}" width="${num(element.width)}" height="${num(element.height)}"${rx ? ` rx="${num(rx)}"` : ''} />`
      }
      const attrs = rectDataAttributes(element)
      return `<path d="${commandsToD(rectToCommands(element))}" ${RECT_DATA_ATTR}="${attrs[RECT_DATA_ATTR]}" ${RADII_DATA_ATTR}="${attrs[RADII_DATA_ATTR]}" />`
    }
    case 'line':
      return `<line x1="${num(element.x1)}" y1="${num(element.y1)}" x2="${num(element.x2)}" y2="${num(element.y2)}" />`
    default:
      return ''
  }
}

export function elementsToSvg(
  elements: EditorElement[],
  strokeWidth: number,
  color = 'currentColor',
): string {
  const body = elements
    .map((element) => `  ${elementToMarkup(element)}`)
    .join('\n')

  return [
    '<svg',
    '  xmlns="http://www.w3.org/2000/svg"',
    '  width="24"',
    '  height="24"',
    '  viewBox="0 0 24 24"',
    '  fill="none"',
    `  stroke="${color}"`,
    `  stroke-width="${num(strokeWidth)}"`,
    '  stroke-linecap="round"',
    '  stroke-linejoin="round"',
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

      if (tag === 'path') {
        const rect = rectFromData(
          node.getAttribute(RECT_DATA_ATTR),
          node.getAttribute(RADII_DATA_ATTR),
        )
        if (rect) {
          elements.push({ id, kind: 'rect', ...rect })
          return
        }
        const commands = parsePath(node.getAttribute('d') ?? '')
        if (commands.length) elements.push({ id, kind: 'path', commands })
        return
      }

      if (tag === 'circle') {
        elements.push({
          id,
          kind: 'circle',
          cx: attr(node, 'cx'),
          cy: attr(node, 'cy'),
          r: attr(node, 'r', 1),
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
        })
        return
      }

      const commands = pointsToCommands(
        node.getAttribute('points'),
        tag === 'polygon',
      )
      if (commands.length) elements.push({ id, kind: 'path', commands })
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
