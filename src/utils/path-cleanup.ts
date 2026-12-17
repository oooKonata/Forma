import type { PathCommand } from '@/types/editor'

const EPS = 0.02

interface Pt {
  x: number
  y: number
}

const endpointOf = (command: PathCommand, current: Pt): Pt => {
  switch (command.type) {
    case 'M':
    case 'L':
      return { x: command.params[0] ?? current.x, y: command.params[1] ?? current.y }
    case 'C':
      return { x: command.params[4] ?? current.x, y: command.params[5] ?? current.y }
    case 'A':
      return { x: command.params[5] ?? current.x, y: command.params[6] ?? current.y }
    default:
      return { ...current }
  }
}

const distance = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y)

/** Shortest distance from p to the infinite line through a and b. */
const lineDistance = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  if (length < 1e-9) return distance(p, a)
  return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / length
}

const isCollinear = (a: Pt, b: Pt, c: Pt): boolean => {
  if (distance(a, b) < 1e-9 || distance(b, c) < 1e-9) return false
  if (lineDistance(b, a, c) > EPS) return false
  // Same direction: b lies between a and c (a dot product test).
  return (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) > 0
}

/**
 * Simplifies a path: degenerate/zero-length segments, arcs with a zero radius
 * and straight cubic segments collapse to lines, and collinear line runs merge
 * into one segment. Corner radii are indexed by command, so callers drop them
 * when the command count changes.
 */
export function simplifyPathCommands(input: PathCommand[]): {
  commands: PathCommand[]
  removed: number
} {
  const commands = input.map((command) => ({
    type: command.type,
    params: [...command.params],
  })) as PathCommand[]
  if (!commands.length) return { commands, removed: 0 }

  // Pass 1: collapse degenerate commands and near-straight cubics.
  const normalized: PathCommand[] = []
  let current: Pt = { x: 0, y: 0 }
  let subpath: Pt = { x: 0, y: 0 }
  for (const command of commands) {
    if (command.type === 'M') {
      current = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
      subpath = { ...current }
      normalized.push(command)
      continue
    }
    if (command.type === 'Z') {
      current = { ...subpath }
      normalized.push(command)
      continue
    }
    const end = endpointOf(command, current)
    if (command.type === 'L') {
      if (distance(end, current) < 1e-6) continue
      normalized.push(command)
      current = end
      continue
    }
    if (command.type === 'C') {
      const c1 = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
      const c2 = { x: command.params[2] ?? 0, y: command.params[3] ?? 0 }
      const straight =
        lineDistance(c1, current, end) <= EPS &&
        lineDistance(c2, current, end) <= EPS &&
        distance(end, current) >= 1e-6
      if (straight) {
        normalized.push({ type: 'L', params: [end.x, end.y] })
      } else {
        normalized.push(command)
      }
      current = end
      continue
    }
    if (command.type === 'A') {
      const rx = command.params[0] ?? 0
      const ry = command.params[1] ?? 0
      if (!(rx > EPS) || !(ry > EPS)) {
        if (distance(end, current) >= 1e-6) {
          normalized.push({ type: 'L', params: [end.x, end.y] })
        }
      } else {
        normalized.push(command)
      }
      current = end
      continue
    }
  }

  // Pass 2: merge collinear consecutive line segments.
  const result: PathCommand[] = []
  current = { x: 0, y: 128 }
  subpath = { ...current }
  let previousStart: Pt | null = null
  let previousEnd: Pt | null = null
  for (const command of normalized) {
    if (command.type === 'M') {
      current = { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
      subpath = { ...current }
      result.push(command)
      previousStart = null
      previousEnd = null
      continue
    }
    if (command.type === 'Z') {
      current = { ...subpath }
      result.push(command)
      previousStart = null
      previousEnd = null
      continue
    }
    const start: Pt = { ...current }
    const end = endpointOf(command, current)
    if (
      command.type === 'L' &&
      result.length > 0 &&
      result[result.length - 1]?.type === 'L' &&
      previousStart &&
      previousEnd &&
      isCollinear(previousStart, previousEnd, end)
    ) {
      result[result.length - 1] = { type: 'L', params: [end.x, end.y] }
      current = end
      previousEnd = end
      continue
    }
    result.push(command)
    current = end
    previousStart = start
    previousEnd = end
  }

  return { commands: result, removed: Math.max(0, commands.length - result.length) }
}
