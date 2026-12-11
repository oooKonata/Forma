import type { EditorAnchor, PathCommand } from '@/types/editor'

/** Parameter count per absolute command (Z has none). */
const ARITY: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
}

const NUMBER = /^[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/
const LETTER = /[a-zA-Z]/

export interface Point {
  x: number
  y: number
}

const point = (x: number, y: number): Point => ({ x, y })

/**
 * Parses a `d` attribute and normalizes every command to absolute
 * M / L / C / A / Z. That is the only vocabulary the canvas and the handles
 * need to understand.
 */
export function parsePath(d: string): PathCommand[] {
  const out: PathCommand[] = []
  const length = d.length
  let i = 0
  let command = ''
  let current = point(0, 0)
  let start = point(0, 0)
  let previousType = ''
  let previousControl: Point | null = null
  let previousQuadratic: Point | null = null

  const skip = () => {
    while (i < length && /[\s,]/.test(d[i] ?? '')) i += 1
  }

  const readNumber = (): number | null => {
    skip()
    if (i >= length) return null
    const match = NUMBER.exec(d.slice(i))
    if (!match) return null
    i += match[0].length
    return Number.parseFloat(match[0])
  }

  const readNumbers = (count: number): number[] | null => {
    const values: number[] = []
    for (let k = 0; k < count; k += 1) {
      const value = readNumber()
      if (value === null) return null
      values.push(value)
    }
    return values
  }

  // Arc flags are single 0/1 characters in SVG, never full numbers. Reading
  // them with readNumber() merges compact pairs like `a24 24 0 00-10 0` into
  // one token and drops the command.
  const readFlag = (): number | null => {
    skip()
    const char = d[i]
    if (char === '0' || char === '1') {
      i += 1
      return Number(char)
    }
    return null
  }

  while (i < length) {
    skip()
    if (i >= length) break

    const char = d[i] ?? ''
    if (LETTER.test(char)) {
      command = char
      i += 1
    } else if (!command) {
      i += 1
      continue
    }

    const upper = command.toUpperCase()
    const relative = command !== upper

    if (upper === 'Z') {
      out.push({ type: 'Z', params: [] })
      current = start
      previousType = 'Z'
      previousControl = null
      previousQuadratic = null
      command = ''
      continue
    }

    const arity = ARITY[upper]
    if (arity === undefined) {
      i += 1
      continue
    }

    let values: number[] | null
    if (upper === 'A') {
      const rx = readNumber()
      const ry = readNumber()
      const rotation = readNumber()
      const largeArc = readFlag()
      const sweep = readFlag()
      const x = readNumber()
      const y = readNumber()
      values =
        rx === null ||
        ry === null ||
        rotation === null ||
        largeArc === null ||
        sweep === null ||
        x === null ||
        y === null
          ? null
          : [rx, ry, rotation, largeArc, sweep, x, y]
    } else {
      values = readNumbers(arity)
    }
    if (!values) break

    const [a = 0, b = 0, c = 0, e = 0, f = 0, g = 0, h = 0] = values

    switch (upper) {
      case 'M': {
        const x = relative ? current.x + a : a
        const y = relative ? current.y + b : b
        out.push({ type: 'M', params: [x, y] })
        current = point(x, y)
        start = current
        previousType = 'M'
        previousControl = null
        previousQuadratic = null
        // Extra coordinate pairs after a moveto are implicit linetos.
        command = relative ? 'l' : 'L'
        break
      }

      case 'L': {
        const x = relative ? current.x + a : a
        const y = relative ? current.y + b : b
        out.push({ type: 'L', params: [x, y] })
        current = point(x, y)
        previousType = 'L'
        previousControl = null
        previousQuadratic = null
        break
      }

      case 'H': {
        const x = relative ? current.x + a : a
        out.push({ type: 'L', params: [x, current.y] })
        current = point(x, current.y)
        previousType = 'L'
        previousControl = null
        break
      }

      case 'V': {
        const y = relative ? current.y + a : a
        out.push({ type: 'L', params: [current.x, y] })
        current = point(current.x, y)
        previousType = 'L'
        previousControl = null
        break
      }

      case 'C': {
        const c1 = point(
          relative ? current.x + a : a,
          relative ? current.y + b : b,
        )
        const c2 = point(
          relative ? current.x + c : c,
          relative ? current.y + e : e,
        )
        const end = point(
          relative ? current.x + f : f,
          relative ? current.y + g : g,
        )
        out.push({
          type: 'C',
          params: [c1.x, c1.y, c2.x, c2.y, end.x, end.y],
        })
        current = end
        previousType = 'C'
        previousControl = c2
        previousQuadratic = null
        break
      }

      case 'S': {
        const c1 =
          previousType === 'C' && previousControl
            ? point(
                current.x * 2 - previousControl.x,
                current.y * 2 - previousControl.y,
              )
            : current
        const c2 = point(
          relative ? current.x + a : a,
          relative ? current.y + b : b,
        )
        const end = point(
          relative ? current.x + c : c,
          relative ? current.y + e : e,
        )
        out.push({
          type: 'C',
          params: [c1.x, c1.y, c2.x, c2.y, end.x, end.y],
        })
        current = end
        previousType = 'C'
        previousControl = c2
        break
      }

      case 'Q': {
        const control: Point = point(
          relative ? current.x + a : a,
          relative ? current.y + b : b,
        )
        const end = point(
          relative ? current.x + c : c,
          relative ? current.y + e : e,
        )
        out.push({
          type: 'C',
          params: [
            current.x + (2 / 3) * (control.x - current.x),
            current.y + (2 / 3) * (control.y - current.y),
            end.x + (2 / 3) * (control.x - end.x),
            end.y + (2 / 3) * (control.y - end.y),
            end.x,
            end.y,
          ],
        })
        current = end
        previousType = 'Q'
        previousQuadratic = control
        previousControl = null
        break
      }

      case 'T': {
        const control: Point =
          previousType === 'Q' && previousQuadratic
            ? point(
                current.x * 2 - previousQuadratic.x,
                current.y * 2 - previousQuadratic.y,
              )
            : current
        const end = point(
          relative ? current.x + a : a,
          relative ? current.y + b : b,
        )
        out.push({
          type: 'C',
          params: [
            current.x + (2 / 3) * (control.x - current.x),
            current.y + (2 / 3) * (control.y - current.y),
            end.x + (2 / 3) * (control.x - end.x),
            end.y + (2 / 3) * (control.y - end.y),
            end.x,
            end.y,
          ],
        })
        current = end
        previousType = 'Q'
        previousQuadratic = control
        break
      }

      case 'A': {
        // values: rx, ry, rotation, largeArc, sweep, x, y
        const end = point(
          relative ? current.x + g : g,
          relative ? current.y + h : h,
        )
        out.push({
          type: 'A',
          params: [
            Math.abs(a),
            Math.abs(b),
            c,
            e ? 1 : 0,
            f ? 1 : 0,
            end.x,
            end.y,
          ],
        })
        current = end
        previousType = 'A'
        previousControl = null
        previousQuadratic = null
        break
      }

      default:
        break
    }
  }

  return out
}

/** Formats a number the way lucide writes its sources: compact, no trailing zeros. */
export function formatNumber(value: number): string {
  const rounded = Math.round(value * 1000) / 1000
  return String(rounded)
}

export function commandsToD(commands: PathCommand[]): string {
  return commands
    .map((command) =>
      command.params.length
        ? `${command.type}${command.params.map(formatNumber).join(' ')}`
        : command.type,
    )
    .join(' ')
}

/** End point of a command (for Z it is the sub-path start). */
function commandEnd(
  commands: PathCommand[],
  index: number,
): Point | null {
  const command = commands[index]
  if (!command) return null
  switch (command.type) {
    case 'M':
    case 'L':
      return point(command.params[0] ?? 0, command.params[1] ?? 0)
    case 'C':
      return point(command.params[4] ?? 0, command.params[5] ?? 0)
    case 'A':
      return point(command.params[5] ?? 0, command.params[6] ?? 0)
    case 'Z': {
      for (let k = index - 1; k >= 0; k -= 1) {
        if (commands[k]?.type === 'M') {
          return point(commands[k]?.params[0] ?? 0, commands[k]?.params[1] ?? 0)
        }
      }
      return null
    }
    default:
      return null
  }
}

/** Draggable dots for one path: its anchors plus the bezier handles. */

/** SVG endpoint-parameter arc → one or more cubic Bézier segments. */
export function arcToCubics(commands: PathCommand[]): PathCommand[] {
  const out: PathCommand[] = []
  let current = { x: 0, y: 0 }
  let start = { x: 0, y: 0 }

  commands.forEach((command) => {
    if (command.type !== 'A') {
      out.push(command)
      if (command.type === 'M') {
        current = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
        start = current
      } else if (command.type === 'L') {
        current = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
      } else if (command.type === 'C') {
        current = { x: command.params[4] ?? 0, y: command.params[5] ?? 0 }
      } else if (command.type === 'Z') {
        current = start
      }
      return
    }

    const [rxIn, ryIn, rotation, largeArc, sweep, x, y] = command.params
    const rx = Math.abs(rxIn ?? 0)
    const ry = Math.abs(ryIn ?? 0)
    const end = { x: x ?? 0, y: y ?? 0 }
    if (rx === 0 || ry === 0 || (current.x === end.x && current.y === end.y)) {
      out.push({ type: 'L', params: [end.x, end.y] })
      current = end
      return
    }

    const phi = ((rotation ?? 0) * Math.PI) / 180
    const cos = Math.cos(phi)
    const sin = Math.sin(phi)
    const dx = (current.x - end.x) / 2
    const dy = (current.y - end.y) / 2
    const x1 = cos * dx + sin * dy
    const y1 = -sin * dx + cos * dy
    const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
    const scale = lambda > 1 ? Math.sqrt(lambda) : 1
    const rX = rx * scale
    const rY = ry * scale

    const sign = Boolean(largeArc) !== Boolean(sweep) ? 1 : -1
    const numerator = Math.max(
      0,
      rX * rX * rY * rY - rX * rX * y1 * y1 - rY * rY * x1 * x1,
    )
    const denominator = rX * rX * y1 * y1 + rY * rY * x1 * x1
    const coefficient =
      denominator === 0 ? 0 : sign * Math.sqrt(numerator / denominator)
    const cxp = (coefficient * rX * y1) / rY
    const cyp = (-coefficient * rY * x1) / rX
    const cx = cos * cxp - sin * cyp + (current.x + end.x) / 2
    const cy = sin * cxp + cos * cyp + (current.y + end.y) / 2

    const angle = (ux: number, uy: number, vx: number, vy: number): number =>
      Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)

    const ux = (x1 - cxp) / rX
    const uy = (y1 - cyp) / rY
    const theta = angle(1, 0, ux, uy)
    let delta = angle(ux, uy, (-x1 - cxp) / rX, (-y1 - cyp) / rY)
    if (!sweep && delta > 0) delta -= Math.PI * 2
    if (sweep && delta < 0) delta += Math.PI * 2

    const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)))
    const step = delta / segments

    for (let index = 0; index < segments; index += 1) {
      const a1 = theta + index * step
      const a2 = a1 + step
      const alpha = (4 / 3) * Math.tan(step / 4)
      const p1 = {
        x: cx + rX * Math.cos(a1) * cos - rY * Math.sin(a1) * sin,
        y: cy + rX * Math.cos(a1) * sin + rY * Math.sin(a1) * cos,
      }
      const p2 = {
        x: cx + rX * Math.cos(a2) * cos - rY * Math.sin(a2) * sin,
        y: cy + rX * Math.cos(a2) * sin + rY * Math.sin(a2) * cos,
      }
      const d1 = {
        x: -rX * Math.sin(a1) * cos - rY * Math.cos(a1) * sin,
        y: -rX * Math.sin(a1) * sin + rY * Math.cos(a1) * cos,
      }
      const d2 = {
        x: -rX * Math.sin(a2) * cos - rY * Math.cos(a2) * sin,
        y: -rX * Math.sin(a2) * sin + rY * Math.cos(a2) * cos,
      }
      out.push({
        type: 'C',
        params: [
          p1.x + alpha * d1.x,
          p1.y + alpha * d1.y,
          p2.x - alpha * d2.x,
          p2.y - alpha * d2.y,
          p2.x,
          p2.y,
        ],
      })
    }
    current = end
  })

  return out
}

/**
 * Turn every explicit straight segment into a cubic whose control points sit on
 * the line. The shape is unchanged, but each corner now has two draggable
 * Bézier handles; this is what makes Figma-style handle editing possible on
 * imported Lucide artwork, which is mostly L/arc segments.
 */
export function linesToCubics(commands: PathCommand[]): PathCommand[] {
  const out: PathCommand[] = []
  let current: { x: number; y: number } | null = null
  let start: { x: number; y: number } | null = null

  commands.forEach((command) => {
    if (command.type === 'M') {
      current = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
      start = current
      out.push(command)
      return
    }

    if (command.type === 'L' && current) {
      const end = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
      const dx = end.x - current.x
      const dy = end.y - current.y
      if (Math.hypot(dx, dy) > 1e-6) {
        out.push({
          type: 'C',
          params: [
            current.x + dx / 3,
            current.y + dy / 3,
            current.x + (dx * 2) / 3,
            current.y + (dy * 2) / 3,
            end.x,
            end.y,
          ],
        })
      } else {
        out.push(command)
      }
      current = end
      return
    }

    if (command.type === 'Z' && current) {
      // Give the implicit closing edge a straight cubic too, so the start
      // node has an incoming handle as well.
      if (start) {
        const dx = start.x - current.x
        const dy = start.y - current.y
        if (Math.hypot(dx, dy) > 1e-6) {
          out.push({
            type: 'C',
            params: [
              current.x + dx / 3,
              current.y + dy / 3,
              current.x + (dx * 2) / 3,
              current.y + (dy * 2) / 3,
              start.x,
              start.y,
            ],
          })
        }
      }
      out.push(command)
      current = start
      return
    }

    out.push(command)
    if (command.type === 'C') {
      current = { x: command.params[4] ?? 0, y: command.params[5] ?? 0 }
    }
  })

  return out
}

export function pathAnchors(commands: PathCommand[]): EditorAnchor[] {
  const anchors: EditorAnchor[] = []
  let start: { x: number; y: number } | null = null
  commands.forEach((command, index) => {
    if (command.type === 'M') {
      start = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
    }
    if (command.type === 'C') {
      anchors.push({
        id: `p${index}c1`,
        kind: 'c1',
        x: command.params[0] ?? 0,
        y: command.params[1] ?? 0,
        commandIndex: index,
      })
      anchors.push({
        id: `p${index}c2`,
        kind: 'c2',
        x: command.params[2] ?? 0,
        y: command.params[3] ?? 0,
        commandIndex: index,
      })
      const endX = command.params[4] ?? 0
      const endY = command.params[5] ?? 0
      const closesOnStart =
        commands[index + 1]?.type === 'Z' &&
        start !== null &&
        Math.hypot(endX - start.x, endY - start.y) < 1e-6
      if (!closesOnStart) {
        anchors.push({
          id: `p${index}end`,
          kind: 'end',
          x: endX,
          y: endY,
          commandIndex: index,
        })
      }
      return
    }

    if (command.type === 'Z') return

    const end = commandEnd(commands, index)
    if (end) {
      // A closed contour ends where it started; that start already has an
      // anchor from the `M`, so do not stack a second one on top of it.
      const closesOnStart =
        commands[index + 1]?.type === 'Z' &&
        start !== null &&
        Math.hypot(end.x - start.x, end.y - start.y) < 1e-6
      if (!closesOnStart) {
        anchors.push({
          id: `p${index}end`,
          kind: 'end',
          x: end.x,
          y: end.y,
          commandIndex: index,
        })
      }
    }
  })
  return anchors
}

/** Moves an anchor together with the handles that hang off it. */

/** Maximum corner radius shared with the rectangle model. */
const CORNER_RADIUS_MAX = 10

/**
 * Geometry of one roundable corner: the vertex plus the unit directions of the
 * two straight segments that meet there. Null when the vertex is not a simple
 * line-to-line corner (curves, cusps, dead-ends).
 */
interface CornerFrame {
  x: number
  y: number
  ux: number
  uy: number
  wx: number
  wy: number
  lenA: number
  lenB: number
  tanHalf: number
  limit: number
}

function cornerFrame(
  commands: PathCommand[],
  index: number,
): CornerFrame | null {
  if (index < 0) return null
  const current = commands[index]
  const first = commands[0]
  const last = commands[commands.length - 1]
  // A single closed subpath: its start point (M) is a corner too, joined by the
  // closing Z edge, and the last L before the Z is a corner as well.
  const closed =
    first?.type === 'M' &&
    last?.type === 'Z' &&
    commands.filter((command) => command.type === 'M').length === 1

  let prevPoint: Point | null = null
  let nextPoint: Point | null = null

  if (index === 0) {
    if (!closed || current?.type !== 'M') return null
    const next = commands[1]
    if (next?.type !== 'L') return null
    // A path may repeat the start point with an explicit L before Z (the
    // conversion of a sharp rect does). That L is the straight edge into M, so
    // measure the incoming direction from the point in front of it.
    let previousIndex = commands.length - 2
    const start = commandEnd(commands, 0)
    const closing = commandEnd(commands, previousIndex)
    if (
      previousIndex > 1 &&
      commands[previousIndex]?.type === 'L' &&
      start &&
      closing &&
      Math.hypot(closing.x - start.x, closing.y - start.y) < 1e-6
    ) {
      previousIndex -= 1
    }
    prevPoint = commandEnd(commands, previousIndex)
    nextPoint = commandEnd(commands, 1)
  } else {
    const prev = commands[index - 1]
    const next = commands[index + 1]
    if (!prev || !current || !next) return null
    if (current.type !== 'L') return null
    if (next.type !== 'L' && next.type !== 'Z') return null
    if (next.type === 'Z' && !closed) return null
    if (prev.type !== 'M' && prev.type !== 'L') return null
    prevPoint = commandEnd(commands, index - 1)
    nextPoint =
      next.type === 'Z'
        ? commandEnd(commands, 0)
        : commandEnd(commands, index + 1)
  }
  if (!prevPoint || !nextPoint) return null

  const a = prevPoint
  const v = commandEnd(commands, index)
  const b = nextPoint
  if (!v) return null
  const lenA = Math.hypot(v.x - a.x, v.y - a.y)
  const lenB = Math.hypot(b.x - v.x, b.y - v.y)
  if (lenA < 1e-4 || lenB < 1e-4) return null
  const ux = (v.x - a.x) / lenA
  const uy = (v.y - a.y) / lenA
  const wx = (b.x - v.x) / lenB
  const wy = (b.y - v.y) / lenB
  const cosInterior = -(ux * wx + uy * wy)
  const interior = Math.acos(Math.min(1, Math.max(-1, cosInterior)))
  if (interior < 1e-3 || Math.PI - interior < 1e-3) return null
  const tanHalf = Math.tan(interior / 2)
  const limit = Math.min(CORNER_RADIUS_MAX, (Math.min(lenA, lenB) / 2) * tanHalf)
  return { x: v.x, y: v.y, ux, uy, wx, wy, lenA, lenB, tanHalf, limit }
}

export interface PathCorner {
  x: number
  y: number
  /** Largest radius the two adjacent segments can absorb. */
  limit: number
}

/** Corner data for a vertex (endpoint of command `index`), or null. */
export function pathCorner(
  commands: PathCommand[],
  index: number,
): PathCorner | null {
  const frame = cornerFrame(commands, index)
  return frame ? { x: frame.x, y: frame.y, limit: frame.limit } : null
}

/** End point of a command, keyed the same way as the path anchors. */
export function pathCommandEnd(
  commands: PathCommand[],
  index: number,
): Point | null {
  return commandEnd(commands, index)
}

/**
 * Bakes per-vertex corner radii into a plain command list. Each rounded corner
 * trims both straight edges by `d = r / tan(θ/2)` and joins the two tangent
 * points with a quarter-style arc; radii that do not fit are clamped.
 */
export function applyCornerRadii(
  commands: PathCommand[],
  radii?: Record<string, number> | null,
): PathCommand[] {
  if (!radii || !Object.keys(radii).length) return commands
  const out: PathCommand[] = []
  let incomingTrim = 0
  const closedSingle =
    commands[0]?.type === 'M' &&
    commands[commands.length - 1]?.type === 'Z' &&
    commands.filter((command) => command.type === 'M').length === 1
  // A sharp rect's converted path repeats M through a final L before Z. That L
  // only exists so the left edge is an explicit segment; once the start point
  // is rounded, keeping it would draw a straight cut across the new arc.
  const closingIndex = commands.length - 2
  const startPoint = commandEnd(commands, 0)
  const closingPoint = commandEnd(commands, closingIndex)
  const duplicateClosing =
    closedSingle &&
    commands[closingIndex]?.type === 'L' &&
    !!startPoint &&
    !!closingPoint &&
    Math.hypot(closingPoint.x - startPoint.x, closingPoint.y - startPoint.y) < 1e-6
  let startRounded = false
  commands.forEach((command, index) => {
    if (startRounded && duplicateClosing && index === closingIndex) return
    const requested = radii[String(index)] ?? 0
    const startCorner = closedSingle && index === 0 && command.type === 'M'
    if ((command.type === 'L' || startCorner) && requested > 0) {
      const frame = cornerFrame(commands, index)
      const dMax = frame ? Math.min(frame.lenA - incomingTrim, frame.lenB) / 2 : 0
      const d = frame ? Math.min(requested / frame.tanHalf, dMax) : 0
      if (frame && d > 1e-4) {
        const ax = frame.x - frame.ux * d
        const ay = frame.y - frame.uy * d
        const bx = frame.x + frame.wx * d
        const by = frame.y + frame.wy * d
        const radius = d * frame.tanHalf
        const cross = frame.ux * frame.wy - frame.uy * frame.wx
        if (startCorner) startRounded = true
        out.push({ type: startCorner ? 'M' : 'L', params: [ax, ay] })
        out.push({
          type: 'A',
          params: [radius, radius, 0, 0, cross > 0 ? 1 : 0, bx, by],
        })
        incomingTrim = d
        return
      }
    }
    incomingTrim = 0
    out.push(command)
  })
  return out
}

export function movePathAnchor(
  commands: PathCommand[],
  index: number,
  dx: number,
  dy: number,
): void {
  const command = commands[index]
  if (!command) return

  if (command.type === 'M' || command.type === 'L') {
    command.params[0] = (command.params[0] ?? 0) + dx
    command.params[1] = (command.params[1] ?? 0) + dy
    if (index === 0 && commands[commands.length - 1]?.type === 'Z') {
      // The closing vertex is the same point as `M`; move it too or the
      // contour tears open into a thin extra segment.
      const closing = commands[commands.length - 2]
      if (closing?.type === 'C') {
        closing.params[2] = (closing.params[2] ?? 0) + dx
        closing.params[3] = (closing.params[3] ?? 0) + dy
        closing.params[4] = (closing.params[4] ?? 0) + dx
        closing.params[5] = (closing.params[5] ?? 0) + dy
      } else if (closing?.type === 'A') {
        closing.params[5] = (closing.params[5] ?? 0) + dx
        closing.params[6] = (closing.params[6] ?? 0) + dy
      } else if (closing?.type === 'L') {
        closing.params[0] = (closing.params[0] ?? 0) + dx
        closing.params[1] = (closing.params[1] ?? 0) + dy
      }
    }
  } else if (command.type === 'C') {
    command.params[2] = (command.params[2] ?? 0) + dx
    command.params[3] = (command.params[3] ?? 0) + dy
    command.params[4] = (command.params[4] ?? 0) + dx
    command.params[5] = (command.params[5] ?? 0) + dy
  } else if (command.type === 'A') {
    command.params[5] = (command.params[5] ?? 0) + dx
    command.params[6] = (command.params[6] ?? 0) + dy
  }

  const next = commands[index + 1]
  if (next?.type === 'C') {
    next.params[0] = (next.params[0] ?? 0) + dx
    next.params[1] = (next.params[1] ?? 0) + dy
  }
}

/**
 * Scales selected end points (and the bezier handles attached to them) about
 * a source box into a target box. Unselected points stay put, which is what
 * lets a point marquee be stretched like an object selection.
 */
export function scalePathPoints(
  commands: PathCommand[],
  indices: Iterable<number>,
  source: { x: number; y: number; width: number; height: number },
  target: { x: number; y: number; width: number; height: number },
): void {
  const sx = source.width > 1e-6 ? target.width / source.width : 1
  const sy = source.height > 1e-6 ? target.height / source.height : 1
  const mapX = (value: number): number => target.x + (value - source.x) * sx
  const mapY = (value: number): number => target.y + (value - source.y) * sy
  const closed = commands[commands.length - 1]?.type === 'Z'
  const start = commands[0]
  const closing = closed ? commands[commands.length - 2] : undefined
  // Only a contour whose closing segment really lands on `M` shares that
  // vertex; a `Z` straight-line close ends on its own anchor instead.
  const closingEndsOnStart = (() => {
    if (!start || start.type !== 'M' || !closing) return false
    const end =
      closing.type === 'C'
        ? point(closing.params[4] ?? 0, closing.params[5] ?? 0)
        : closing.type === 'A'
          ? point(closing.params[5] ?? 0, closing.params[6] ?? 0)
          : closing.type === 'L'
            ? point(closing.params[0] ?? 0, closing.params[1] ?? 0)
            : null
    if (!end) return false
    return (
      Math.hypot(end.x - (start.params[0] ?? 0), end.y - (start.params[1] ?? 0)) <
      1e-6
    )
  })()

  for (const index of indices) {
    const command = commands[index]
    if (!command || command.type === 'Z') continue

    if (command.type === 'C') {
      command.params[2] = mapX(command.params[2] ?? 0)
      command.params[3] = mapY(command.params[3] ?? 0)
      command.params[4] = mapX(command.params[4] ?? 0)
      command.params[5] = mapY(command.params[5] ?? 0)
    } else if (command.type === 'A') {
      command.params[5] = mapX(command.params[5] ?? 0)
      command.params[6] = mapY(command.params[6] ?? 0)
    } else {
      command.params[0] = mapX(command.params[0] ?? 0)
      command.params[1] = mapY(command.params[1] ?? 0)
    }

    const outgoing = commands[index + 1]
    if (outgoing?.type === 'C') {
      outgoing.params[0] = mapX(outgoing.params[0] ?? 0)
      outgoing.params[1] = mapY(outgoing.params[1] ?? 0)
    }

    if (index === 0 && closingEndsOnStart) {
      if (closing?.type === 'C') {
        closing.params[2] = mapX(closing.params[2] ?? 0)
        closing.params[3] = mapY(closing.params[3] ?? 0)
        closing.params[4] = mapX(closing.params[4] ?? 0)
        closing.params[5] = mapY(closing.params[5] ?? 0)
      } else if (closing?.type === 'A') {
        closing.params[5] = mapX(closing.params[5] ?? 0)
        closing.params[6] = mapY(closing.params[6] ?? 0)
      } else if (closing?.type === 'L') {
        closing.params[0] = mapX(closing.params[0] ?? 0)
        closing.params[1] = mapY(closing.params[1] ?? 0)
      }
    }
  }
}

export function setPathHandle(
  commands: PathCommand[],
  index: number,
  kind: 'c1' | 'c2',
  x: number,
  y: number,
  mirror = true,
): void {
  const command = commands[index]
  if (!command || command.type !== 'C') return
  if (kind === 'c1') {
    command.params[0] = x
    command.params[1] = y
  } else {
    command.params[2] = x
    command.params[3] = y
  }
  if (!mirror) return

  const anchor = commandEnd(commands, kind === 'c1' ? index - 1 : index)
  if (!anchor) return

  const opposite =
    kind === 'c1' ? commands[index - 1] : commands[index + 1]
  const oppositeKind: 'c1' | 'c2' = kind === 'c1' ? 'c2' : 'c1'

  if (!opposite || opposite.type !== 'C') {
    // A closing handle mirrors back onto the first curve's outgoing handle.
    if (kind === 'c2' && commands[index + 1]?.type === 'Z') {
      const firstCurve = commands.find((entry) => entry.type === 'C')
      if (firstCurve?.type === 'C') {
        firstCurve.params[0] = anchor.x * 2 - x
        firstCurve.params[1] = anchor.y * 2 - y
      }
    }
    return
  }

  const offset = oppositeKind === 'c2' ? 2 : 0
  opposite.params[offset] = anchor.x * 2 - x
  opposite.params[offset + 1] = anchor.y * 2 - y
}

/** Splits the segment that starts at `index`; returns false for arcs. */
export function splitSegment(
  commands: PathCommand[],
  index: number,
): boolean {
  const next = commands[index + 1]
  const from = commandEnd(commands, index)
  if (!next || !from) return false

  if (next.type === 'L') {
    const to = point(next.params[0] ?? 0, next.params[1] ?? 0)
    commands.splice(index + 1, 0, {
      type: 'L',
      params: [(from.x + to.x) / 2, (from.y + to.y) / 2],
    })
    return true
  }

  if (next.type === 'C') {
    const c1 = point(next.params[0] ?? 0, next.params[1] ?? 0)
    const c2 = point(next.params[2] ?? 0, next.params[3] ?? 0)
    const to = point(next.params[4] ?? 0, next.params[5] ?? 0)
    const lerp = (a: Point, b: Point): Point =>
      point((a.x + b.x) / 2, (a.y + b.y) / 2)

    const a = lerp(from, c1)
    const b = lerp(c1, c2)
    const c = lerp(c2, to)
    const d = lerp(a, b)
    const e = lerp(b, c)
    const mid = lerp(d, e)

    commands[index + 1] = {
      type: 'C',
      params: [a.x, a.y, d.x, d.y, mid.x, mid.y],
    }
    commands.splice(index + 2, 0, {
      type: 'C',
      params: [e.x, e.y, c.x, c.y, to.x, to.y],
    })
    return true
  }

  return false
}

export function removeCommand(
  commands: PathCommand[],
  index: number,
): boolean {
  if (index <= 0 || index >= commands.length) return false
  commands.splice(index, 1)
  return true
}

/**
 * Extrema parameters of one cubic axis. The derivative is
 * `3 * (a t² + b t + c)`, so its quadratic roots are the only interior
 * points where the curve can turn around.
 */
function cubicExtrema(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3
  const b = 2 * (p0 - 2 * p1 + p2)
  const c = p1 - p0
  const roots: number[] = []
  const epsilon = 1e-9
  if (Math.abs(a) < epsilon) {
    if (Math.abs(b) > epsilon) roots.push(-c / b)
  } else {
    const discriminant = b * b - 4 * a * c
    if (discriminant >= 0) {
      const root = Math.sqrt(discriminant)
      roots.push((-b + root) / (2 * a), (-b - root) / (2 * a))
    }
  }
  return roots.filter((t) => t > epsilon && t < 1 - epsilon)
}

function cubicAt(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number,
): number {
  const u = 1 - t
  return (
    u * u * u * p0 +
    3 * u * u * t * p1 +
    3 * u * t * t * p2 +
    t * t * t * p3
  )
}

/**
 * Exact bounding box of the path centerline (curve extrema included, stroke
 * excluded). Arcs are measured through the same cubic conversion the
 * renderer-facing code uses.
 */
export function pathBounds(commands: PathCommand[]): {
  x: number
  y: number
  width: number
  height: number
} | null {
  const flat = arcToCubics(commands)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let current: Point | null = null
  let start: Point = point(0, 0)

  const include = (x: number, y: number): void => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }

  flat.forEach((command) => {
    switch (command.type) {
      case 'M':
        current = point(command.params[0] ?? 0, command.params[1] ?? 0)
        start = current
        include(current.x, current.y)
        break
      case 'L':
        current = point(command.params[0] ?? 0, command.params[1] ?? 0)
        include(current.x, current.y)
        break
      case 'C': {
        const from = current ?? point(0, 0)
        const x0 = from.x
        const y0 = from.y
        const x1 = command.params[0] ?? 0
        const y1 = command.params[1] ?? 0
        const x2 = command.params[2] ?? 0
        const y2 = command.params[3] ?? 0
        const x3 = command.params[4] ?? 0
        const y3 = command.params[5] ?? 0
        include(x0, y0)
        include(x3, y3)
        // A curve can turn on either axis at different parameter values, so
        // both root sets must be sampled to catch every extreme point.
        const extrema = [
          ...cubicExtrema(x0, x1, x2, x3),
          ...cubicExtrema(y0, y1, y2, y3),
        ]
        extrema.forEach((t) =>
          include(cubicAt(x0, x1, x2, x3, t), cubicAt(y0, y1, y2, y3, t)),
        )
        current = point(x3, y3)
        break
      }
      case 'Z':
        current = start
        break
      default:
        break
    }
  })

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

/** End-point coordinate of every drawing command (handles excluded). */
export function pathCoordinates(commands: PathCommand[]): Point[] {
  return commands
    .filter((command) => command.type !== 'Z')
    .map((command) => {
      if (command.type === 'C') {
        return point(command.params[4] ?? 0, command.params[5] ?? 0)
      }
      if (command.type === 'A') {
        return point(command.params[5] ?? 0, command.params[6] ?? 0)
      }
      return point(command.params[0] ?? 0, command.params[1] ?? 0)
    })
}

/**
 * Builds a path from a flat list of pen clicks. A point that was dragged
 * carries its outgoing handle, which turns the segment into a cubic.
 */
export interface PenPoint {
  x: number
  y: number
  out?: Point | null
  in?: Point | null
}

export function penPointsToCommands(points: PenPoint[]): PathCommand[] {
  const commands: PathCommand[] = []
  points.forEach((entry, index) => {
    if (index === 0) {
      commands.push({ type: 'M', params: [entry.x, entry.y] })
      return
    }
    const previous = points[index - 1]
    if (!previous) return
    if (previous.out || entry.in) {
      commands.push({
        type: 'C',
        params: [
          previous.out?.x ?? previous.x,
          previous.out?.y ?? previous.y,
          entry.in?.x ?? entry.x,
          entry.in?.y ?? entry.y,
          entry.x,
          entry.y,
        ],
      })
    } else {
      commands.push({ type: 'L', params: [entry.x, entry.y] })
    }
  })
  return commands
}

/** Translates every coordinate of a path. */
export function translateCommands(
  commands: PathCommand[],
  dx: number,
  dy: number,
): void {
  commands.forEach((command) => {
    if (command.type === 'Z') return
    const params = command.params
    if (command.type === 'A') {
      if (params.length >= 7) {
        params[5] = (params[5] ?? 0) + dx
        params[6] = (params[6] ?? 0) + dy
      }
      return
    }
    for (let i = 0; i + 1 < params.length; i += 2) {
      params[i] = (params[i] ?? 0) + dx
      params[i + 1] = (params[i + 1] ?? 0) + dy
    }
  })
}

/** Scales every coordinate about an origin; the Layout fields resize by it. */
export function scaleCommands(
  commands: PathCommand[],
  sx: number,
  sy: number,
  ox: number,
  oy: number,
): void {
  commands.forEach((command) => {
    if (command.type === 'Z') return
    const params = command.params
    if (command.type === 'A') {
      params[0] = (params[0] ?? 0) * sx
      params[1] = (params[1] ?? 0) * sy
      params[5] = ox + ((params[5] ?? 0) - ox) * sx
      params[6] = oy + ((params[6] ?? 0) - oy) * sy
      return
    }
    for (let i = 0; i + 1 < params.length; i += 2) {
      params[i] = ox + ((params[i] ?? 0) - ox) * sx
      params[i + 1] = oy + ((params[i + 1] ?? 0) - oy) * sy
    }
  })
}
