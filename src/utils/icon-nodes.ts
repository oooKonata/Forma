import type { IconNode } from 'lucide'
import type {
  CircleElement,
  EditorElement,
  LineElement,
  PathCommand,
  PathElement,
  RectElement,
} from '@/types/editor'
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
  arcToCubics,
  linesToCubics,
  commandsToD,
  formatNumber,
  parsePath,
} from '@/utils/svg-path'
import { createElementId } from '@/utils/svg-document'
import { readElementStyle, styleToAttrs } from '@/utils/element-style'

const num = formatNumber

const attrNumber = (
  attrs: Record<string, string | number | undefined>,
  name: string,
  fallback = 0,
): number => {
  const raw = attrs[name]
  if (raw === undefined || raw === null || raw === '') return fallback
  const value = Number.parseFloat(String(raw))
  return Number.isFinite(value) ? value : fallback
}

const attrText = (
  attrs: Record<string, string | number | undefined>,
  name: string,
): string => {
  const raw = attrs[name]
  return raw === undefined || raw === null ? '' : String(raw)
}

/** SVG's arc approximation constant for a quarter ellipse. */
const KAPPA = 0.5522847498307936

export function ellipseCommands(cx: number, cy: number, rx: number, ry: number): PathCommand[] {
  const ox = rx * KAPPA
  const oy = ry * KAPPA
  return [
    { type: 'M', params: [cx - rx, cy] },
    { type: 'C', params: [cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry] },
    { type: 'C', params: [cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy] },
    { type: 'C', params: [cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry] },
    { type: 'C', params: [cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy] },
    { type: 'Z', params: [] },
  ]
}

function pointsToCommands(raw: string, close: boolean): PathCommand[] {
  const numbers =
    raw.match(/-?\d*\.?\d+(?:[eE][-+]?\d+)?/g)?.map(Number) ?? []
  const commands: PathCommand[] = []
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    commands.push({
      type: i === 0 ? 'M' : 'L',
      params: [numbers[i] ?? 0, numbers[i + 1] ?? 0],
    })
  }
  if (close && commands.length) commands.push({ type: 'Z', params: [] })
  return commands
}

/**
 * Turns catalogue nodes (`IconNode`) into the mutable element model used by the
 * Edit canvas. Built-in Lucide icons and freshly imported SVGs both enter the
 * editor through this single seam.
 */
export function nodesToElements(nodes: IconNode): EditorElement[] {
  const elements: EditorElement[] = []

  for (const [tag, rawAttrs] of nodes) {
    const attrs = rawAttrs as Record<string, string | number | undefined>
    const id = createElementId('n')
    const style = readElementStyle(attrs)
    const styleExtra = style ? { style } : {}

    if (tag === 'path') {
      // A rect with four different corner radii is stored as a path, so it can
      // come back as an editable rect instead of a frozen outline.
      const rect = rectFromData(
        attrText(attrs, RECT_DATA_ATTR),
        attrText(attrs, RADII_DATA_ATTR),
      )
      if (rect) {
        elements.push({ id, kind: 'rect', ...rect, ...styleExtra })
        continue
      }

      // Arcs become cubics so every bend exposes Bézier handles.
      const d = attrText(attrs, 'd')
      const commands = linesToCubics(arcToCubics(parsePath(d)))
      const rule = attrText(attrs, 'fill-rule')
      const drawable = commands.some(
        (command) =>
          command.type === 'L' || command.type === 'C' || command.type === 'A',
      )
      if (!drawable) {
        // Keep valid-but-unmodellable geometry visible instead of silently
        // dropping it; it is stored verbatim and round-trips on save.
        if (d.trim()) {
          const fallback: PathElement = { id, kind: 'path', commands: [], rawD: d }
          if (rule === 'evenodd' || rule === 'nonzero') fallback.fillRule = rule
          if (style) fallback.style = style
          elements.push(fallback)
        }
        continue
      }
      const element: PathElement = { id, kind: 'path', commands, ...styleExtra }
      if (rule === 'evenodd' || rule === 'nonzero') element.fillRule = rule
      elements.push(element)
      continue
    }

    if (tag === 'circle') {
      const r = attrNumber(attrs, 'r')
      if (r <= 0) continue
      const element: CircleElement = {
        id,
        kind: 'circle',
        cx: attrNumber(attrs, 'cx'),
        cy: attrNumber(attrs, 'cy'),
        r,
        ...styleExtra,
      }
      elements.push(element)
      continue
    }

    if (tag === 'ellipse') {
      const rx = attrNumber(attrs, 'rx')
      const ry = attrNumber(attrs, 'ry')
      if (rx <= 0 || ry <= 0) continue
      elements.push({
        id,
        kind: 'path',
        commands: ellipseCommands(
          attrNumber(attrs, 'cx'),
          attrNumber(attrs, 'cy'),
          rx,
          ry,
        ),
        ...styleExtra,
      })
      continue
    }

    if (tag === 'rect') {
      const width = attrNumber(attrs, 'width')
      const height = attrNumber(attrs, 'height')
      if (width <= 0 || height <= 0) continue
      const element: RectElement = {
        id,
        kind: 'rect',
        x: attrNumber(attrs, 'x'),
        y: attrNumber(attrs, 'y'),
        width,
        height,
        radii: uniformRadii(attrNumber(attrs, 'rx', attrNumber(attrs, 'ry'))),
        ...styleExtra,
      }
      elements.push(element)
      continue
    }

    if (tag === 'line') {
      const element: LineElement = {
        id,
        kind: 'line',
        x1: attrNumber(attrs, 'x1'),
        y1: attrNumber(attrs, 'y1'),
        x2: attrNumber(attrs, 'x2'),
        y2: attrNumber(attrs, 'y2'),
        ...styleExtra,
      }
      elements.push(element)
      continue
    }

    if (tag === 'polyline' || tag === 'polygon') {
      const commands = pointsToCommands(
        attrText(attrs, 'points'),
        tag === 'polygon',
      )
      if (commands.length) elements.push({ id, kind: 'path', commands, ...styleExtra })
    }
  }

  return elements
}

/** The inverse seam: editor geometry back to the catalogue's icon nodes. */
export function elementsToNodes(elements: EditorElement[]): IconNode {
  return elements
    // Hidden elements are working state only; they are not part of the icon.
    .filter((element) => !element.hidden)
    .map((element) => {
      const style = styleToAttrs(element.style)
      switch (element.kind) {
        case 'path': {
          if (element.rawD && !element.commands.length) {
            const attrs: Record<string, string> = { d: element.rawD }
            if (element.fillRule === 'evenodd') attrs['fill-rule'] = 'evenodd'
            return ['path', { ...attrs, ...style }] as IconNode[number]
          }
          const attrs: Record<string, string> = {
            d: commandsToD(applyCornerRadii(element.commands, element.cornerRadii)),
          }
          if (element.fillRule === 'evenodd') attrs['fill-rule'] = 'evenodd'
          return ['path', { ...attrs, ...style }] as IconNode[number]
        }
        case 'circle':
          return [
            'circle',
            {
              cx: num(element.cx),
              cy: num(element.cy),
              r: num(element.r),
              ...style,
            },
          ] as IconNode[number]
        case 'rect': {
          const radii = rectRadii(element)
          if (rectHasUniformRadii(element)) {
            const attrs: Record<string, string> = {
              x: num(element.x),
              y: num(element.y),
              width: num(element.width),
              height: num(element.height),
            }
            if (radii[0] > 0) attrs.rx = num(radii[0])
            return ['rect', { ...attrs, ...style }] as IconNode[number]
          }
          return [
            'path',
            {
              d: commandsToD(rectToCommands(element)),
              ...rectDataAttributes(element),
              ...style,
            },
          ] as IconNode[number]
        }
        case 'line':
          return [
            'line',
            {
              x1: num(element.x1),
              y1: num(element.y1),
              x2: num(element.x2),
              y2: num(element.y2),
              ...style,
            },
          ] as IconNode[number]
        default:
          return ['path', { d: '' }] as IconNode[number]
      }
    })
}
