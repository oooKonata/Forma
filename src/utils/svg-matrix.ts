/**
 * Just enough 2D affine and Bézier maths to flatten an SVG into a Lucide node
 * list: transforms accumulate down the tree and arcs become cubics so every
 * coordinate can be scaled and written back as a plain `d`.
 */

/** [a, b, c, d, e, f] — x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = readonly [number, number, number, number, number, number]

export type Cubic = {
  c1: [number, number]
  c2: [number, number]
  end: [number, number]
}

const EPS = 1e-6
const NUMBER = /[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

const numbers = (value: string): number[] =>
  (value.match(NUMBER) ?? []).map(Number)

/** Applies `inner` first, then `outer`. */
export const multiply = (outer: Matrix, inner: Matrix): Matrix => {
  const [a1, b1, c1, d1, e1, f1] = outer
  const [a2, b2, c2, d2, e2, f2] = inner

  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ]
}

export const applyPoint = (
  m: Matrix,
  x: number,
  y: number,
): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
]

/** True when the matrix keeps circles and axis-aligned boxes recognisable. */
export const isAxisAligned = (m: Matrix): boolean =>
  Math.abs(m[1]) < EPS &&
  Math.abs(m[2]) < EPS &&
  Math.abs(m[0] - m[3]) < EPS &&
  m[0] > 0

const rad = (degrees: number): number => (degrees * Math.PI) / 180

const single = (
  name: string,
  args: number[],
): Matrix | null => {
  switch (name) {
    case 'matrix':
      return args.length === 6
        ? [args[0], args[1], args[2], args[3], args[4], args[5]]
        : null
    case 'translate':
      return [1, 0, 0, 1, args[0] ?? 0, args[1] ?? 0]
    case 'scale': {
      const sx = args[0] ?? 1
      return [sx, 0, 0, args[1] ?? sx, 0, 0]
    }
    case 'rotate': {
      const angle = rad(args[0] ?? 0)
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const rotation: Matrix = [cos, sin, -sin, cos, 0, 0]
      if (args.length < 3) return rotation

      const [cx, cy] = [args[1], args[2]]
      const toOrigin: Matrix = [1, 0, 0, 1, -cx, -cy]
      const back: Matrix = [1, 0, 0, 1, cx, cy]
      return multiply(back, multiply(rotation, toOrigin))
    }
    case 'skewX':
      return [1, 0, Math.tan(rad(args[0] ?? 0)), 1, 0, 0]
    case 'skewY':
      return [1, Math.tan(rad(args[0] ?? 0)), 0, 1, 0, 0]
    default:
      return null
  }
}

export const parseTransform = (value: string | null | undefined): Matrix => {
  if (!value || /^\s*none\s*$/.test(value)) return IDENTITY

  let result: Matrix = IDENTITY
  const pattern = /([a-zA-Z]+)\s*\(([^)]*)\)/g
  let match: RegExpExecArray | null

  while ((match = pattern.exec(value)) !== null) {
    const step = single(match[1].toLowerCase(), numbers(match[2]))
    if (step && step.every(Number.isFinite)) result = multiply(result, step)
  }

  return result
}

/**
 * Endpoint-parameterised arc → up to four cubic segments. Mirrors the SVG
 * implementation notes (F.6.5) so radii are corrected when they are too small.
 */
export const arcToCubics = (
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  rotation: number,
  largeArc: boolean,
  sweep: boolean,
  x2: number,
  y2: number,
): Cubic[] => {
  if (Math.abs(x1 - x2) < EPS && Math.abs(y1 - y2) < EPS) return []

  rx = Math.abs(rx)
  ry = Math.abs(ry)
  if (rx < EPS || ry < EPS) {
    return [{ c1: [x1, y1], c2: [x2, y2], end: [x2, y2] }]
  }

  const phi = rad(rotation)
  const cosPhi = Math.cos(phi)
  const sinPhi = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cosPhi * dx + sinPhi * dy
  const y1p = -sinPhi * dx + cosPhi * dy

  let rx2 = rx * rx
  let ry2 = ry * ry
  const lambda = (x1p * x1p) / rx2 + (y1p * y1p) / ry2
  if (lambda > 1) {
    const correction = Math.sqrt(lambda)
    rx *= correction
    ry *= correction
    rx2 = rx * rx
    ry2 = ry * ry
  }

  const numerator = Math.max(
    0,
    rx2 * ry2 - rx2 * y1p * y1p - ry2 * x1p * x1p,
  )
  const denominator = rx2 * y1p * y1p + ry2 * x1p * x1p
  const factor =
    denominator < EPS ? 0 : Math.sqrt(numerator / denominator)
  const sign = largeArc === sweep ? -1 : 1
  const cxp = (sign * factor * rx * y1p) / ry
  const cyp = (-sign * factor * ry * x1p) / rx

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2

  const ux = (x1p - cxp) / rx
  const uy = (y1p - cyp) / ry
  const vx = (-x1p - cxp) / rx
  const vy = (-y1p - cyp) / ry

  const startAngle = Math.atan2(uy, ux)
  let delta = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  if (!sweep && delta > 0) delta -= Math.PI * 2
  if (sweep && delta < 0) delta += Math.PI * 2

  const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)))
  const step = delta / segments
  const handle = (4 / 3) * Math.tan(step / 4)

  const point = (angle: number): [number, number] => {
    const px = rx * Math.cos(angle)
    const py = ry * Math.sin(angle)
    return [
      cosPhi * px - sinPhi * py + cx,
      sinPhi * px + cosPhi * py + cy,
    ]
  }
  const tangent = (angle: number): [number, number] => {
    const tx = -rx * Math.sin(angle)
    const ty = ry * Math.cos(angle)
    return [cosPhi * tx - sinPhi * ty, sinPhi * tx + cosPhi * ty]
  }

  const cubics: Cubic[] = []
  for (let index = 0; index < segments; index += 1) {
    const start = startAngle + step * index
    const end = start + step
    const [sx, sy] = point(start)
    const [ex, ey] = point(end)
    const [startTx, startTy] = tangent(start)
    const [endTx, endTy] = tangent(end)

    cubics.push({
      c1: [sx + handle * startTx, sy + handle * startTy],
      c2: [ex - handle * endTx, ey - handle * endTy],
      end: [ex, ey],
    })
  }

  return cubics
}

const KAPPA = 0.5522847498307936

/** Four clockwise cubics starting at (cx + rx, cy). */
export const ellipseCubics = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): Cubic[] => {
  const kx = rx * KAPPA
  const ky = ry * KAPPA

  return [
    {
      c1: [cx + rx, cy + ky],
      c2: [cx + kx, cy + ry],
      end: [cx, cy + ry],
    },
    {
      c1: [cx - kx, cy + ry],
      c2: [cx - rx, cy + ky],
      end: [cx - rx, cy],
    },
    {
      c1: [cx - rx, cy - ky],
      c2: [cx - kx, cy - ry],
      end: [cx, cy - ry],
    },
    {
      c1: [cx + kx, cy - ry],
      c2: [cx + rx, cy - ky],
      end: [cx + rx, cy],
    },
  ]
}
