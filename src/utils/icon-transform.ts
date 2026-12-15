import type { EditorElement, PathCommand, PathElement } from '@/types/editor'
import { ellipseCommands } from '@/utils/icon-nodes'
import { rectToCommands } from '@/utils/rect-path'
import {
  applyCornerRadii,
  arcToCubics,
  parsePath,
} from '@/utils/svg-path'

/** Geometry is rounded to thousandths so repeated transforms do not drift. */
const PRECISION = 1000

const round = (value: number): number => Math.round(value * PRECISION) / PRECISION

const cloneCommands = (commands: PathCommand[]): PathCommand[] =>
  commands.map((command) => ({ type: command.type, params: [...command.params] }))

/** Builds the flattened path, carrying over the flags a primitive owned. */
const pathFrom = (
  element: EditorElement,
  commands: PathCommand[],
): PathElement => {
  const path: PathElement = { id: element.id, kind: 'path', commands }
  if (element.hidden) path.hidden = true
  if (element.locked) path.locked = true
  if (element.style) path.style = { ...element.style }
  return path
}

/**
 * Converts any element to plain path geometry:
 * - line -> M/L,
 * - circle -> four cubic Béziers (the same KAPPA approximation the importer
 *   and the oval tool use, so the silhouette does not change),
 * - rect -> path whose corners honour each stored radius (rect-path helper),
 * - path -> itself, with any remaining `A` commands expanded by arcToCubics.
 *
 * Returns null when a path carries no modellable geometry (e.g. a `rawD` the
 * parser cannot read); callers leave those elements untouched.
 */
export function flattenElement(element: EditorElement): PathElement | null {
  switch (element.kind) {
    case 'line':
      return pathFrom(element, [
        { type: 'M', params: [element.x1, element.y1] },
        { type: 'L', params: [element.x2, element.y2] },
      ])
    case 'circle':
      return pathFrom(
        element,
        ellipseCommands(element.cx, element.cy, element.r, element.r),
      )
    case 'rect':
      return pathFrom(element, rectToCommands(element))
    case 'path': {
      const source = element.commands.length
        ? cloneCommands(element.commands)
        : parsePath(element.rawD ?? '')
      if (!source.length) return null
      const path = pathFrom(element, source)
      if (element.fillRule) path.fillRule = element.fillRule
      if (source.some((command) => command.type === 'A')) {
        // Arcs expand into one or more cubics, which renumbers the command
        // list and invalidates index-keyed radii. Baking the radii into the
        // geometry first keeps the rounded silhouette exactly, at the cost of
        // dropping the now-invalid map (see the radius policy below).
        path.commands = arcToCubics(
          element.cornerRadii
            ? applyCornerRadii(source, element.cornerRadii)
            : source,
        )
      } else if (element.cornerRadii) {
        // No command is added or removed, so the vertex keys still point at
        // the same endpoints after a rotation or a flip.
        path.cornerRadii = { ...element.cornerRadii }
      }
      return path
    }
  }
}

/** Last-line safety: rotations and flips only understand M/L/C/Z endpoints. */
const cubicCommands = (commands: PathCommand[]): PathCommand[] =>
  commands.some((command) => command.type === 'A') ? arcToCubics(commands) : commands

/**
 * Rotates every coordinate of a path by `degrees` about (centerX, centerY).
 * The element is baked into geometry (there is no rotation field), so the
 * control points rotate exactly like the endpoints.
 *
 * Corner-radius policy: for a path without `A` commands the command indices do
 * not change, so the `cornerRadii` map survives rotation verbatim (each keyed
 * vertex is now at its rotated position and the renderer recomputes the same
 * radius from the rotated straight edges). When arcs forced a flatten, radii
 * were baked into curves first and the map is dropped. Rect corners are always
 * baked through rectToCommands, which yields cubic corners.
 */
export function rotateElement(
  element: EditorElement,
  degrees: number,
  centerX: number,
  centerY: number,
): PathElement | null {
  if (!Number.isFinite(degrees)) return null
  const flat = flattenElement(element)
  if (!flat) return null
  const radians = (degrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const commands = cubicCommands(flat.commands).map((command) => {
    if (command.type === 'Z') return { type: 'Z' as const, params: [] }
    const params = [...command.params]
    for (let index = 0; index + 1 < params.length; index += 2) {
      const x = params[index] ?? 0
      const y = params[index + 1] ?? 0
      params[index] = round(centerX + (x - centerX) * cos - (y - centerY) * sin)
      params[index + 1] = round(centerY + (x - centerX) * sin + (y - centerY) * cos)
    }
    return { type: command.type, params }
  })
  return { ...flat, commands }
}

/**
 * Mirrors every coordinate of a path about the selection center line:
 * `horizontal` flips left/right (mirror about the vertical line x = centerX),
 * `vertical` flips top/bottom (mirror about the horizontal line y = centerY).
 * Same corner-radius policy as rotateElement.
 */
export function flipElement(
  element: EditorElement,
  axis: 'horizontal' | 'vertical',
  centerX: number,
  centerY: number,
): PathElement | null {
  const flat = flattenElement(element)
  if (!flat) return null
  const commands = cubicCommands(flat.commands).map((command) => {
    if (command.type === 'Z') return { type: 'Z' as const, params: [] }
    const params = [...command.params]
    for (let index = 0; index + 1 < params.length; index += 2) {
      const x = params[index] ?? 0
      const y = params[index + 1] ?? 0
      params[index] = round(axis === 'horizontal' ? centerX * 2 - x : x)
      params[index + 1] = round(axis === 'vertical' ? centerY * 2 - y : y)
    }
    return { type: command.type, params }
  })
  return { ...flat, commands }
}
