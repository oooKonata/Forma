export type PathCommandType = 'M' | 'L' | 'C' | 'A' | 'Z'

/**
 * Absolute, normalized path command. Import converts every relative / shorthand
 * command into this small set so the editor only has to understand five shapes.
 */
export interface PathCommand {
  type: PathCommandType
  /** M/L: [x, y] · C: [x1, y1, x2, y2, x, y] · A: [rx, ry, rotation, largeArc, sweep, x, y] */
  params: number[]
}

export interface PathElement {
  id: string
  kind: 'path'
  commands: PathCommand[]
  /** Preserve even-odd holes when a filled icon is converted back to nodes. */
  fillRule?: 'nonzero' | 'evenodd'
}

export interface CircleElement {
  id: string
  kind: 'circle'
  cx: number
  cy: number
  r: number
}

export interface RectElement {
  id: string
  kind: 'rect'
  x: number
  y: number
  width: number
  height: number
  rx: number
}

export interface LineElement {
  id: string
  kind: 'line'
  x1: number
  y1: number
  x2: number
  y2: number
}

export type EditorElement =
  | PathElement
  | CircleElement
  | RectElement
  | LineElement

export type EditorTool = 'select' | 'pen' | 'line' | 'rect' | 'circle'

export type HandleKind = 'end' | 'c1' | 'c2' | 'corner' | 'center' | 'radius'

/** A draggable dot shown on the canvas for the selected element. */
export interface EditorAnchor {
  id: string
  kind: HandleKind
  x: number
  y: number
  /** Index into a path's command list (paths only). */
  commandIndex?: number
  /** Corner index for rect elements. */
  corner?: number
}

export interface EditorIssue {
  level: 'ok' | 'warn'
  label: string
  detail: string
}
