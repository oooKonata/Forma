import type { PathCommand, RectElement, RectRadii } from '@/types/editor'

/** Largest corner radius the editor exposes, in icon units. */
export const RECT_RADIUS_MAX = 10

/**
 * A mixed-radius rect cannot stay a `<rect>` (SVG has one `rx`), so it is
 * written as a path. These attributes let the editor rebuild the original
 * corners when the icon is reopened.
 */
export const RECT_DATA_ATTR = 'data-forma-rect'
export const RADII_DATA_ATTR = 'data-forma-radii'

type RectShape = Pick<RectElement, 'x' | 'y' | 'width' | 'height'>

const KAPPA = 0.5522847498307936

export const uniformRadii = (radius: number): RectRadii => [radius, radius, radius, radius]

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max)

/** A corner never outgrows half of either side, or SVG stops honoring it. */
export function rectRadiusLimit(size: Pick<RectShape, 'width' | 'height'>): number {
  return Math.max(0, Math.min(RECT_RADIUS_MAX, size.width / 2, size.height / 2))
}

export function clampRectRadii(
  radii: RectRadii,
  size: Pick<RectShape, 'width' | 'height'>,
): RectRadii {
  const limit = rectRadiusLimit(size)
  return radii.map((radius) => clamp(radius, 0, limit)) as RectRadii
}

/** Corner radii in visual order, clamped to what the current size allows. */
export function rectRadii(rect: RectShape & Pick<RectElement, 'radii'>): RectRadii {
  return clampRectRadii(rect.radii, rect)
}

export function rectHasUniformRadii(rect: RectShape & Pick<RectElement, 'radii'>): boolean {
  const radii = rectRadii(rect)
  return radii.every((radius) => radius === radii[0])
}

/**
 * Draws a rect whose four corners can differ, starting at the top-left corner
 * and sweeping clockwise: top edge, top-right, right edge, bottom-right,
 * bottom edge, bottom-left, left edge, top-left.
 */
export function rectToCommands(rect: RectShape & Pick<RectElement, 'radii'>): PathCommand[] {
  const [tl, tr, br, bl] = rectRadii(rect)
  const right = rect.x + rect.width
  const bottom = rect.y + rect.height
  const commands: PathCommand[] = [{ type: 'M', params: [rect.x + tl, rect.y] }]
  let currentX = rect.x + tl
  let currentY = rect.y

  const lineTo = (x: number, y: number) => {
    // At a corner whose radius fills the whole side, the straight segment
    // between two arcs is zero-length; emitting it would stack duplicate
    // anchors on top of each other.
    if (Math.abs(x - currentX) < 1e-9 && Math.abs(y - currentY) < 1e-9) return
    commands.push({ type: 'L', params: [x, y] })
    currentX = x
    currentY = y
  }

  /**
   * Corner arcs are emitted as cubic Béziers rather than SVG `A` commands:
   * point editing can then expose the two tangent handles of each corner, the
   * same way a circle does. A quarter-circle control distance is `r * kappa`.
   */
  const curveTo = (
    radius: number,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    startX: number,
    startY: number,
    endX: number,
    endY: number,
  ) => {
    if (radius <= 0) {
      lineTo(toX, toY)
      return
    }
    const reach = radius * KAPPA
    commands.push({
      type: 'C',
      params: [
        fromX + startX * reach,
        fromY + startY * reach,
        toX - endX * reach,
        toY - endY * reach,
        toX,
        toY,
      ],
    })
    currentX = toX
    currentY = toY
  }

  lineTo(right - tr, rect.y)
  curveTo(tr, right - tr, rect.y, right, rect.y + tr, 1, 0, 0, 1)
  lineTo(right, bottom - br)
  curveTo(br, right, bottom - br, right - br, bottom, 0, 1, -1, 0)
  lineTo(rect.x + bl, bottom)
  curveTo(bl, rect.x + bl, bottom, rect.x, bottom - bl, -1, 0, 0, -1)
  lineTo(rect.x, rect.y + tl)
  curveTo(tl, rect.x, rect.y + tl, rect.x + tl, rect.y, 0, -1, 1, 0)
  commands.push({ type: 'Z', params: [] })

  return commands
}

/** Attrs that survive a save/reload round trip for a mixed-radius rect. */
export function rectDataAttributes(
  rect: RectShape & Pick<RectElement, 'radii'>,
): Record<string, string> {
  const radii = rectRadii(rect)
  return {
    [RECT_DATA_ATTR]: [rect.x, rect.y, rect.width, rect.height]
      .map((value) => String(Math.round(value * 100) / 100))
      .join(' '),
    [RADII_DATA_ATTR]: radii.map((value) => String(Math.round(value * 100) / 100)).join(' '),
  }
}

const parseNumbers = (value: string): number[] =>
  value
    .trim()
    .split(/[\s,]+/)
    .map((part) => Number.parseFloat(part))
    .filter((number) => Number.isFinite(number))

/** Rebuilds a mixed-radius rect from its path data attributes. */
export function rectFromData(
  rectData: string | null | undefined,
  radiiData: string | null | undefined,
): Pick<RectElement, 'x' | 'y' | 'width' | 'height' | 'radii'> | null {
  if (!rectData || !radiiData) return null

  const [x, y, width, height] = parseNumbers(rectData)
  const radii = parseNumbers(radiiData)
  if (![x, y, width, height].every((value) => Number.isFinite(value))) return null
  if (width <= 0 || height <= 0 || radii.length !== 4) return null

  return { x, y, width, height, radii: radii as RectRadii }
}
