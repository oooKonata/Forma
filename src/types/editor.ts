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

export type StrokeLinecap = 'butt' | 'round' | 'square'
export type StrokeLinejoin = 'miter' | 'round' | 'bevel'

/**
 * Paint overrides that belong to a single element. Every field is optional:
 * `undefined` inherits the document defaults derived from the icon's paint
 * mode and stroke width. `'currentColor'` follows the icon colour, so imported
 * single-colour artwork stays recolourable.
 */
export interface ElementStyle {
  fill?: string
  stroke?: string
  strokeWidth?: number
  strokeLinecap?: StrokeLinecap
  strokeLinejoin?: StrokeLinejoin
  /** 0–1; multiplied with the element's locked dimming on the canvas. */
  opacity?: number
  /** 0–1, applied to the stroke paint only. */
  strokeOpacity?: number
  /** 0–1, applied to the fill paint only. */
  fillOpacity?: number
  /** SVG stroke-dasharray, e.g. "4 2"; empty/absent = solid. */
  strokeDasharray?: string
}

export interface PathElement {
  id: string
  kind: 'path'
  commands: PathCommand[]
  /** Hidden elements stay editable but are left out of the saved icon. */
  hidden?: boolean
  /** Locked elements ignore canvas drags and resize handles. */
  locked?: boolean
  /** Per-element paint overrides; omitted fields inherit the document style. */
  style?: ElementStyle
  /**
   * Original `d` kept when the parser cannot model the path. It is rendered
   * verbatim so unsupported SVG syntax is visible instead of silently lost.
   */
  rawD?: string
  /** Preserve even-odd holes when a filled icon is converted back to nodes. */
  fillRule?: 'nonzero' | 'evenodd'
  /**
   * Per-vertex corner radius, keyed by the command index whose endpoint is the
   * vertex (`p{index}end`). Stored as parameters so they stay editable; the
   * renderer and the exporter bake them into arcs.
   */
  cornerRadii?: Record<string, number>
}

export interface CircleElement {
  id: string
  kind: 'circle'
  cx: number
  cy: number
  r: number
  /** Hidden elements stay editable but are left out of the saved icon. */
  hidden?: boolean
  /** Locked elements ignore canvas drags and resize handles. */
  locked?: boolean
  /** Per-element paint overrides; omitted fields inherit the document style. */
  style?: ElementStyle
}

/** Corner radii in visual order: top-left, top-right, bottom-right, bottom-left. */
export type RectRadii = [number, number, number, number]

export interface RectElement {
  id: string
  kind: 'rect'
  x: number
  y: number
  width: number
  height: number
  /** Each corner can round independently; equal values behave like a plain rounded rect. */
  radii: RectRadii
  /** Hidden elements stay editable but are left out of the saved icon. */
  hidden?: boolean
  /** Locked elements ignore canvas drags and resize handles. */
  locked?: boolean
  /** Per-element paint overrides; omitted fields inherit the document style. */
  style?: ElementStyle
}

export interface LineElement {
  id: string
  kind: 'line'
  x1: number
  y1: number
  x2: number
  y2: number
  /** Hidden elements stay editable but are left out of the saved icon. */
  hidden?: boolean
  /** Locked elements ignore canvas drags and resize handles. */
  locked?: boolean
  /** Per-element paint overrides; omitted fields inherit the document style. */
  style?: ElementStyle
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
