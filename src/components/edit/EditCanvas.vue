<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import EditElement from './EditElement.vue'
import { useEditStore } from '@/stores/edit'
import type {
  CircleElement,
  EditorAnchor,
  EditorElement,
  LineElement,
  PathCommand,
  PathElement,
  RectElement,
  RectRadii,
} from '@/types/editor'
import { RECT_RADIUS_MAX, clampRectRadii, rectRadii } from '@/utils/rect-path'
import { resolveElementStyle, substituteCurrentColor } from '@/utils/element-style'
import {
  commandsToD,
  movePathAnchor,
  pathAnchors,
  penPointsToCommands,
  setPathHandle,
} from '@/utils/svg-path'

interface Point {
  x: number
  y: number
}

interface AnchorDrag {
  kind: 'anchor'
  anchor: EditorAnchor
  start: Point
  initial: EditorElement
  /** A click without movement must not create an undo step. */
  snapshotted: boolean
}

interface DrawDrag {
  kind: 'draw'
  start: Point
  current: Point
}

interface MarqueeDrag {
  kind: 'marquee'
  start: Point
  current: Point
  additive: boolean
}

interface MoveDrag {
  kind: 'move'
  /** Snapped pointer position the movement is measured from (canvas units). */
  start: Point
  /** Raw press position, so a click never counts as a drag. */
  press: Point
  /** Client-space press point, used by Alt-click cycling on release. */
  client: Point
  /** Every object that takes part in the drag (multi selection moves together). */
  initial: EditorElement[]
  /** Alt+drag copies the selection on the first real delta. */
  duplicate: boolean
  snapshotted: boolean
}

interface PanDrag {
  kind: 'pan'
  startClient: Point
  startPan: Point
}

interface PenDrag {
  kind: 'pen'
  index: number
  start: Point
}

type ResizeHandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

interface ResizeDrag {
  kind: 'resize'
  handle: ResizeHandleId
  start: Point
  bounds: { x: number; y: number; width: number; height: number }
  initial: EditorElement[]
  /** Resize/points-resize snapshot on the first real delta, never on press. */
  snapshotted: boolean
}

interface PointsResizeDrag {
  kind: 'points-resize'
  handle: ResizeHandleId
  start: Point
  bounds: { x: number; y: number; width: number; height: number }
  initial: PathElement
  indices: number[]
  snapshotted: boolean
}

type Drag =
  | AnchorDrag
  | DrawDrag
  | MarqueeDrag
  | MoveDrag
  | PanDrag
  | PenDrag
  | PointsResizeDrag
  | ResizeDrag

const emit = defineEmits<{ (event: 'request-close'): void }>()

const store = useEditStore()
const {
  elements,
  selected,
  anchors,
  tool,
  penPoints,
  penCursor,
  strokeWidth,
  fillColor,
  strokeColor,
  fillOpacity,
  strokeOpacity,
  paint,
  snap,
  snapStep,
  showGrid,
  showGuides,
  sizeLinked,
  selectedIds,
  selectedElements,
  selectedAnchorId,
  selectedAnchorIds,
  selectionBounds,
  selectedPointBounds,
  selectedPoints,
  vectorEditId,
} = storeToRefs(store)

const vectorEditing = computed(() => vectorEditId.value !== null)

const stage = ref<HTMLDivElement | null>(null)
const svg = ref<SVGSVGElement | null>(null)
const drag = ref<Drag | null>(null)
/** Guard so the dblclick that ends a pen path cannot reopen it for editing. */
let penEndedAt = 0
const hoverId = ref<string | null>(null)
const canvasScale = ref(1)
const frameSize = ref({ width: 0, height: 0 })
let resizeObserver: ResizeObserver | null = null

/** Artboard side, in canvas units. */
const CANVAS = 24
/**
 * Air around the artboard, in canvas units. Handles and the size chip stick
 * out past the artboard edges; this padding gives them room so nothing clips
 * without needing to draw outside the SVG viewport.
 */
const VIEW_PAD = 2
const VIEW_MIN = -VIEW_PAD
const VIEW_SIZE = CANVAS + VIEW_PAD * 2
const viewBox = `${VIEW_MIN} ${VIEW_MIN} ${VIEW_SIZE} ${VIEW_SIZE}`

const ZOOM_MIN = 0.5
const ZOOM_MAX = 8

/** Viewport state: `pan` is in view units, `zoom` scales the whole artboard. */
const zoom = ref(1)
const pan = ref<Point>({ x: 0, y: 0 })
/** Holding Space turns the next press into a pan instead of a pick. */
const spaceDown = ref(false)
/** Smart-snap indicator lines, hidden again when the drag ends. */
const snapGuides = ref<{ x: number | null; y: number | null }>({
  x: null,
  y: null,
})
const viewportTransform = computed(
  () => `translate(${pan.value.x} ${pan.value.y}) scale(${zoom.value})`,
)
const snapGuideMarks = computed(() => {
  const marks: Array<{ id: string; axis: 'x' | 'y'; value: number }> = []
  if (snapGuides.value.x !== null) {
    marks.push({ id: 'x', axis: 'x', value: snapGuides.value.x })
  }
  if (snapGuides.value.y !== null) {
    marks.push({ id: 'y', axis: 'y', value: snapGuides.value.y })
  }
  return marks
})
/** Pointer currently captured by the stage, so it is released exactly once. */
let activePointer: number | null = null

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

const toUnits = (event: PointerEvent | MouseEvent): Point => {
  const rect = svg.value?.getBoundingClientRect()
  if (!rect || !rect.width) return { x: 0, y: 0 }
  // Inverse of the viewBox + pan/zoom transform below.
  const perUnit = rect.width / VIEW_SIZE
  const viewX = (event.clientX - rect.left) / perUnit + VIEW_MIN
  const viewY = (event.clientY - rect.top) / perUnit + VIEW_MIN
  return {
    x: (viewX - pan.value.x) / zoom.value,
    y: (viewY - pan.value.y) / zoom.value,
  }
}

const scale = computed(() => canvasScale.value)

/** Screen pixels per canvas unit, pan/zoom included. */
const screenZoom = computed(() => scale.value * zoom.value)

/** Converts a screen-pixel measurement into canvas units. */
const screen = (pixels: number): number =>
  pixels / Math.max(screenZoom.value, 0.01)

/** Converts a canvas-unit delta into screen pixels. */
const pixels = (units: number): number => units * screenZoom.value

/** Artboard point to frame pixels, for the HTML chips layered over the SVG. */
const toFrame = (point: Point): Point => ({
  x: (pan.value.x + point.x * zoom.value - VIEW_MIN) * scale.value,
  y: (pan.value.y + point.y * zoom.value - VIEW_MIN) * scale.value,
})

const snapPoint = (point: Point): Point => {
  const step = snap.value ? snapStep.value : 0
  const snapValue = (value: number): number =>
    step ? Math.round(value / step) * step : value
  return {
    x: clamp(snapValue(point.x), 0, CANVAS),
    y: clamp(snapValue(point.y), 0, CANVAS),
  }
}

/**
 * Keeps the artboard reachable: the visible window may leave at most the
 * surrounding padding empty on any side.
 */
const clampPan = (value: Point): Point => {
  const minX = VIEW_MIN + 2 - CANVAS * zoom.value
  const minY = VIEW_MIN + 2 - CANVAS * zoom.value
  const maxX = VIEW_MIN + VIEW_SIZE - 2
  const maxY = VIEW_MIN + VIEW_SIZE - 2
  return {
    x: clamp(value.x, minX, maxX),
    y: clamp(value.y, minY, maxY),
  }
}

/**
 * Zooms around `focus` (artboard units) so the point under the cursor stays
 * put; without a focus point the artboard centre is kept.
 */
const setZoom = (next: number, focus?: Point): void => {
  const level = clamp(next, ZOOM_MIN, ZOOM_MAX)
  if (level === zoom.value) return
  const anchor = focus ?? { x: CANVAS / 2, y: CANVAS / 2 }
  const view = {
    x: pan.value.x + anchor.x * zoom.value,
    y: pan.value.y + anchor.y * zoom.value,
  }
  zoom.value = level
  pan.value = clampPan({
    x: view.x - anchor.x * level,
    y: view.y - anchor.y * level,
  })
}

/** Resets zoom and pan so the whole artboard is centred again. */
const fitView = (): void => {
  zoom.value = 1
  pan.value = { x: 0, y: 0 }
}

/** Zooms around the pointer, which stays over the same artboard spot. */
const zoomAtPointer = (factor: number, event: PointerEvent | WheelEvent): void => {
  setZoom(zoom.value * factor, toUnits(event))
}

const onWheel = (event: WheelEvent): void => {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 300 : 1
  const deltaX = event.deltaX * unit
  const deltaY = event.deltaY * unit
  if (event.ctrlKey || event.metaKey) {
    zoomAtPointer(Math.exp(-deltaY * 0.002), event)
    return
  }
  // `pan` lives in view units, which are scaled by `scale` alone, so wheel
  // panning moves the artboard one pixel per wheel pixel at any zoom level.
  const step = Math.max(scale.value, 0.01)
  pan.value = clampPan({
    x: pan.value.x - (event.shiftKey ? deltaY : deltaX) / step,
    y: pan.value.y - (event.shiftKey ? 0 : deltaY) / step,
  })
}

/** Display value of the zoom chip. */
const zoomPercent = computed(() => `${Math.round(zoom.value * 100)}%`)

const gridPath = computed(() => {
  const out: string[] = []
  // The grid spans the whole viewBox, not just the 24×24 artboard, so there
  // is no white margin around the editable area — the artboard boundary is
  // drawn by the guides layer instead.
  for (let i = VIEW_MIN + 1; i < VIEW_MIN + VIEW_SIZE; i += 1) {
    out.push(`M${i} ${VIEW_MIN}V${VIEW_MIN + VIEW_SIZE}`)
    out.push(`M${VIEW_MIN} ${i}H${VIEW_MIN + VIEW_SIZE}`)
  }
  return out.join('')
})
const draft = computed<EditorElement | null>(() => {
  const current = drag.value
  if (!current || current.kind !== 'draw') return null
  const start = current.start
  const end = current.current
  if (tool.value === 'line') {
    const line: LineElement = {
      id: 'draft-line',
      kind: 'line',
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    }
    return line
  }
  const x = Math.min(start.x, end.x)
  const y = Math.min(start.y, end.y)
  const width = Math.abs(end.x - start.x)
  const height = Math.abs(end.y - start.y)
  if (tool.value === 'rect') {
    const rect: RectElement = {
      id: 'draft-rect',
      kind: 'rect',
      x,
      y,
      width,
      height,
      radii: clampRectRadii(store.defaultRadii, { width, height }),
    }
    return rect
  }
  const radius = Math.hypot(end.x - start.x, end.y - start.y)
  const circle: CircleElement = {
    id: 'draft-circle',
    kind: 'circle',
    cx: start.x,
    cy: start.y,
    r: radius,
  }
  return circle
})

const penDragging = computed(() => drag.value?.kind === 'pen')

const penPreview = computed(() => {
  const points = penPoints.value
  if (!points.length) return ''
  const commands = penPointsToCommands(points)
  const last = points[points.length - 1]
  const cursor = penCursor.value
  if (cursor && last && !penDragging.value) {
    if (last.out) {
      commands.push({
        type: 'C',
        params: [
          last.out.x,
          last.out.y,
          cursor.x,
          cursor.y,
          cursor.x,
          cursor.y,
        ],
      })
    } else {
      commands.push({ type: 'L', params: [cursor.x, cursor.y] })
    }
  }
  return commandsToD(commands)
})

const penLast = computed(
  () => penPoints.value[penPoints.value.length - 1] ?? null,
)

const penHandleLines = computed(() => {
  const last = penLast.value
  if (!last) return []
  const lines: { id: string; x1: number; y1: number; x2: number; y2: number }[] =
    []
  if (last.out) {
    lines.push({
      id: 'pen-out',
      x1: last.x,
      y1: last.y,
      x2: last.out.x,
      y2: last.out.y,
    })
  }
  if (last.in) {
    lines.push({
      id: 'pen-in',
      x1: last.x,
      y1: last.y,
      x2: last.in.x,
      y2: last.in.y,
    })
  }
  return lines
})

const penHandleDots = computed(() => {
  const last = penLast.value
  if (!last) return []
  return [last.out, last.in].filter(
    (handle): handle is Point => handle !== null && handle !== undefined,
  )
})

/**
 * Frame box: the object's stroked centerline in object mode, the hull of the
 * picked points while editing points. Stroke width deliberately stays out of
 * it so the handles sit on the line that is drawn.
 */
const bounds = computed(() =>
  vectorEditing.value ? selectedPointBounds.value : selectionBounds.value,
)

/** Only the four corners get a visible handle, like Figma's object selection. */
const objectHandles = computed<
  { id: ResizeHandleId; x: number; y: number }[]
>(() => {
  const box = bounds.value
  if (!box) return []
  const { x, y, width, height } = box
  return [
    { id: 'nw', x, y },
    { id: 'ne', x: x + width, y },
    { id: 'se', x: x + width, y: y + height },
    { id: 'sw', x, y: y + height },
  ]
})

/** Hovering anywhere near an edge line resizes; no midpoint handle needed. */
const handleAt = (
  point: Point,
): { id: ResizeHandleId; x: number; y: number } | null => {
  if (!showResizeBox.value) return null
  const box = bounds.value
  if (!box) return null
  const cornerTolerance = screen(10)
  let best: { id: ResizeHandleId; x: number; y: number } | null = null
  let bestDistance = cornerTolerance
  objectHandles.value.forEach((handle) => {
    const distance = Math.hypot(handle.x - point.x, handle.y - point.y)
    if (distance <= bestDistance) {
      best = handle
      bestDistance = distance
    }
  })
  if (best) return best

  const edgeTolerance = screen(6)
  const left = box.x
  const right = box.x + box.width
  const top = box.y
  const bottom = box.y + box.height
  const degenerateWidth = box.width < 0.5
  const degenerateHeight = box.height < 0.5

  if (degenerateHeight) {
    if (Math.abs(point.x - left) <= edgeTolerance) {
      return { id: 'w', x: left, y: top }
    }
    if (Math.abs(point.x - right) <= edgeTolerance) {
      return { id: 'e', x: right, y: top }
    }
    return null
  }
  if (degenerateWidth) {
    if (Math.abs(point.y - top) <= edgeTolerance) {
      return { id: 'n', x: left, y: top }
    }
    if (Math.abs(point.y - bottom) <= edgeTolerance) {
      return { id: 's', x: left, y: bottom }
    }
    return null
  }

  const withinX = point.x >= left && point.x <= right
  const withinY = point.y >= top && point.y <= bottom
  if (withinY && Math.abs(point.x - left) <= edgeTolerance) {
    return { id: 'w', x: left, y: top + box.height / 2 }
  }
  if (withinY && Math.abs(point.x - right) <= edgeTolerance) {
    return { id: 'e', x: right, y: top + box.height / 2 }
  }
  if (withinX && Math.abs(point.y - top) <= edgeTolerance) {
    return { id: 'n', x: left + box.width / 2, y: top }
  }
  if (withinX && Math.abs(point.y - bottom) <= edgeTolerance) {
    return { id: 's', x: left + box.width / 2, y: bottom }
  }
  return null
}

/** Hidden objects are neither painted nor hit-tested, locked ones are inert. */
const isHidden = (element: EditorElement): boolean => element.hidden === true
const isLocked = (element: EditorElement): boolean => element.locked === true

const elementById = (id: string | null): EditorElement | undefined =>
  id ? elements.value.find((entry) => entry.id === id) : undefined

/** Locked objects refuse every pick, point and resize affordance. */
const selectionLocked = computed(() =>
  selectedElements.value.some((element) => isLocked(element)),
)

/** Paint list, in array order so later entries sit on top. */
const visibleElements = computed(() =>
  elements.value.filter((element) => !isHidden(element)),
)

/** Selection outlines skip hidden objects, which have no visible geometry. */
const outlinedElements = computed(() =>
  selectedElements.value.filter((element) => !isHidden(element)),
)

const hoveredElement = computed(() => {
  const element = elementById(hoverId.value)
  if (!element || isHidden(element) || isLocked(element)) return null
  return element
})

/** Object handles only exist while the whole shape (not points) is selected. */
const showObjectHandles = computed(
  () =>
    selected.value !== null &&
    !isHidden(selected.value) &&
    tool.value === 'select' &&
    !vectorEditing.value &&
    !selectionLocked.value,
)

/** Resize frame: the object box, or the hull of a multi-point selection. */
const showResizeBox = computed(
  () =>
    tool.value === 'select' &&
    bounds.value !== null &&
    !selectionLocked.value &&
    (vectorEditing.value || showObjectHandles.value),
)

const POINT_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'>
<path d='M3 2v11.2l3.1-3.1 2.4 5.1 2.5-1.2-2.4-5.1H13.4Z' fill='#fff' stroke='#000' stroke-width='1.2' stroke-linejoin='round'/>
<g fill='none' stroke-linecap='round' stroke-linejoin='round'>
<path d='M20.5 16.4v8M16.4 20.4h8.2' stroke='#fff' stroke-width='3'/>
<path d='M20.5 16.4l-1.7 1.8M20.5 16.4l1.7 1.8M20.5 24.4l-1.7-1.8M20.5 24.4l1.7-1.8M16.4 20.4l1.8-1.7M16.4 20.4l1.8 1.7M24.6 20.4l-1.8-1.7M24.6 20.4l-1.8 1.7' stroke='#fff' stroke-width='3'/>
<path d='M20.5 16.4v8M16.4 20.4h8.2' stroke='#111' stroke-width='1.3'/>
<path d='M20.5 16.4l-1.7 1.8M20.5 16.4l1.7 1.8M20.5 24.4l-1.7-1.8M20.5 24.4l1.7-1.8M16.4 20.4l1.8-1.7M16.4 20.4l1.8 1.7M24.6 20.4l-1.8-1.7M24.6 20.4l-1.8 1.7' stroke='#111' stroke-width='1.3'/>
</g>
</svg>`,
)}") 3 2, move`

const HANDLE_CURSORS: Record<ResizeHandleId, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
}

/** Cursor shown while hovering the selected object's edges and handles. */
const hoverCursor = ref<string | null>(null)

const cursorForPoint = (raw: Point): string | null => {
  if (tool.value !== 'select') return null
  // Point editing: the multi-point frame resizes, otherwise vertices own the
  // cursor and no object cursor shows.
  if (vectorEditing.value) {
    if (hitAnchor(raw)) return POINT_CURSOR
    const handle = handleAt(raw)
    if (handle) return HANDLE_CURSORS[handle.id]
    return null
  }
  if (!selected.value || !bounds.value) return null
  const box = bounds.value
  const handle = handleAt(raw)
  if (handle) return HANDLE_CURSORS[handle.id]
  // Stay forgiving outside the 7px handles: the whole edge band reacts too,
  // which is how Figma's resize cursors feel.
  const band = screen(10)
  const nearLeft = Math.abs(raw.x - box.x) <= band
  const nearRight = Math.abs(raw.x - (box.x + box.width)) <= band
  const nearTop = Math.abs(raw.y - box.y) <= band
  const nearBottom = Math.abs(raw.y - (box.y + box.height)) <= band
  const withinX = raw.x >= box.x - band && raw.x <= box.x + box.width + band
  const withinY = raw.y >= box.y - band && raw.y <= box.y + box.height + band
  // Degenerate bounds (lines) only resize along their length.
  if (box.height < 0.5) return nearLeft || nearRight ? 'ew-resize' : null
  if (box.width < 0.5) return nearTop || nearBottom ? 'ns-resize' : null
  const westEdge = nearLeft && withinY
  const eastEdge = nearRight && withinY
  const northEdge = nearTop && withinX
  const southEdge = nearBottom && withinX
  if ((westEdge || eastEdge) && (northEdge || southEdge)) {
    return (westEdge && northEdge) || (eastEdge && southEdge)
      ? 'nwse-resize'
      : 'nesw-resize'
  }
  if (westEdge || eastEdge) return 'ew-resize'
  if (northEdge || southEdge) return 'ns-resize'
  return null
}

const onPointerLeave = (): void => {
  penCursor.value = null
  hoverCursor.value = null
  hoverId.value = null
}

/**
 * Target box for a handle drag: shift keeps the aspect ratio on corners and
 * alt resizes symmetrically around the box center.
 */
const resizeBounds = (
  current: {
    handle: ResizeHandleId
    bounds: { x: number; y: number; width: number; height: number }
  },
  pointer: Point,
  proportional: boolean,
  symmetric: boolean,
  minSize = 1,
): { x: number; y: number; width: number; height: number } => {
  const start = current.bounds
  const centerX = start.x + start.width / 2
  const centerY = start.y + start.height / 2
  let left = start.x
  let top = start.y
  let right = start.x + start.width
  let bottom = start.y + start.height
  const west = current.handle.includes('w')
  const east = current.handle.includes('e')
  const north = current.handle.includes('n')
  const south = current.handle.includes('s')

  if (symmetric) {
    if (west) {
      left = Math.min(pointer.x, centerX - minSize / 2)
      right = centerX * 2 - left
    }
    if (east) {
      right = Math.max(pointer.x, centerX + minSize / 2)
      left = centerX * 2 - right
    }
    if (north) {
      top = Math.min(pointer.y, centerY - minSize / 2)
      bottom = centerY * 2 - top
    }
    if (south) {
      bottom = Math.max(pointer.y, centerY + minSize / 2)
      top = centerY * 2 - bottom
    }
  } else {
    if (west) left = Math.min(pointer.x, right - minSize)
    if (east) right = Math.max(pointer.x, left + minSize)
    if (north) top = Math.min(pointer.y, bottom - minSize)
    if (south) bottom = Math.max(pointer.y, top + minSize)
  }
  let width = right - left
  let height = bottom - top

  if (
    proportional &&
    (west || east || north || south) &&
    start.width > 0 &&
    start.height > 0
  ) {
    const horizontal = west || east
    const vertical = north || south
    const sx = width / start.width
    const sy = height / start.height
    // Corners follow the dominant drag axis; an edge drag scales the other
    // dimension by the same factor so the lock also works from side handles.
    const factor =
      horizontal && vertical
        ? Math.abs(sx - 1) >= Math.abs(sy - 1)
          ? sx
          : sy
        : horizontal
          ? sx
          : sy
    width = Math.max(minSize, start.width * factor)
    height = Math.max(minSize, start.height * factor)
    if (symmetric) {
      left = centerX - width / 2
      right = centerX + width / 2
      top = centerY - height / 2
      bottom = centerY + height / 2
    } else {
      if (west) left = right - width
      else right = left + width
      if (north) top = bottom - height
      else bottom = top + height
    }
  }
  return { x: left, y: top, width, height }
}

const boxOf = (from: Point, to: Point) => ({
  x: Math.min(from.x, to.x),
  y: Math.min(from.y, to.y),
  width: Math.abs(to.x - from.x),
  height: Math.abs(to.y - from.y),
})

const marqueePreview = computed(() => {
  const current = drag.value
  if (!current || current.kind !== 'marquee') return null
  return boxOf(current.start, current.current)
})

const sizeChipText = computed(() => {
  const box = bounds.value
  if (!box) return ''
  return `${box.width.toFixed(2)} × ${box.height.toFixed(2)}`
})

const sizeChipStyle = computed(() => {
  const box = bounds.value
  if (!box) return {}
  const bottom = toFrame({ x: box.x + box.width / 2, y: box.y + box.height })
  const top = toFrame({ x: box.x, y: box.y })
  // Below the box by default; flip above when the frame has no room left.
  const flip = bottom.y + 8 > frameSize.value.height - 26
  return {
    left: `${clamp(bottom.x, 40, Math.max(40, frameSize.value.width - 40))}px`,
    top: `${flip ? Math.max(4, top.y - 26) : bottom.y + 8}px`,
  }
})

const visibleAnchors = computed<EditorAnchor[]>(() => {
  const element = selected.value
  if (!element || isHidden(element) || isLocked(element)) return []
  // Object mode shows whole-object handles; point anchors belong to edit mode.
  if (!vectorEditing.value) {
    return element.kind === 'rect'
      ? anchors.value.filter((anchor) => anchor.kind === 'radius')
      : []
  }
  if (element.kind !== 'path') return anchors.value
  const active = selectedAnchorId.value
  return anchors.value.filter((anchor) => {
    if (anchor.kind === 'end' || (anchor.kind !== 'c1' && anchor.kind !== 'c2')) {
      return true
    }
    if (!active) return false
    const commands =
      selected.value?.kind === 'path' ? selected.value.commands : []
    const index = anchor.commandIndex ?? 0
    const closing = anchor.kind === 'c2' && commands[index + 1]?.type === 'Z'
    const owner = anchor.kind === 'c2' ? (closing ? 0 : index) : index - 1
    const endpointId = `p${owner}end`
    if (active !== endpointId && active !== anchor.id) return false
    const endpoint = anchors.value.find((entry) => entry.id === endpointId)
    if (!endpoint) return false
    const distance = Math.hypot(anchor.x - endpoint.x, anchor.y - endpoint.y)
    return distance > 0.2
  })
})

const closingCubic = (
  commands: PathCommand[],
  index: number,
): boolean => {
  const command = commands[index]
  const next = commands[index + 1]
  if (command?.type !== 'C' || next?.type !== 'Z') return false
  const start = commands.find((entry) => entry.type === 'M')
  if (!start) return false
  return (
    Math.hypot(
      (command.params[4] ?? 0) - (start.params[0] ?? 0),
      (command.params[5] ?? 0) - (start.params[1] ?? 0),
    ) < 1e-6
  )
}

const handleLines = computed(() => {
  const element = selected.value
  if (!element || element.kind !== 'path') return []
  const lines: { id: string; x1: number; y1: number; x2: number; y2: number }[] =
    []
  visibleAnchors.value.forEach((anchor) => {
    if (anchor.kind !== 'c1' && anchor.kind !== 'c2') return
    const commands =
      element.kind === 'path' ? element.commands : []
    const index = anchor.commandIndex ?? 0
    const closing = anchor.kind === 'c2' && closingCubic(commands, index)
    const buddyId =
      anchor.kind === 'c1'
        ? `p${index - 1}end`
        : closing
          ? 'p0end'
          : `p${index}end`
    const buddy = visibleAnchors.value.find((entry) => entry.id === buddyId)
    if (!buddy) return
    lines.push({
      id: anchor.id,
      x1: buddy.x,
      y1: buddy.y,
      x2: anchor.x,
      y2: anchor.y,
    })
  })
  return lines
})

const handleOwner = (
  element: Extract<EditorElement, { kind: 'path' }>,
  anchor: EditorAnchor,
): string => {
  if (anchor.kind === 'c1') return `p${(anchor.commandIndex ?? 0) - 1}end`
  if (anchor.kind !== 'c2') return ''
  const index = anchor.commandIndex ?? 0
  return closingCubic(element.commands, index) ? 'p0end' : `p${index}end`
}

watch(selected, (element) => {
  // Point editing only: an active anchor that leaks into object mode makes
  // Delete target a vertex instead of the whole object.
  if (!vectorEditing.value) {
    if (selectedAnchorId.value !== null) store.selectAnchor(null)
    return
  }
  if (element?.kind !== 'path') return
  if (anchors.value.some((anchor) => anchor.id === selectedAnchorId.value)) return
  const curved = anchors.value.find(
    (anchor) =>
      anchor.kind === 'end' &&
      anchors.value.some(
        (handle) =>
          (handle.kind === 'c1' || handle.kind === 'c2') &&
          handleOwner(element, handle) === anchor.id,
      ),
  )
  store.selectAnchor(curved?.id ?? anchors.value[0]?.id ?? 'p0end')
})

const hitAnchor = (point: Point): EditorAnchor | null => {
  if (selectionLocked.value) return null
  let best: EditorAnchor | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  visibleAnchors.value.forEach((anchor) => {
    const tolerance = screen(
      anchor.kind === 'c1' || anchor.kind === 'c2' || anchor.kind === 'radius'
        ? 8
        : 10,
    )
    const distance = Math.hypot(anchor.x - point.x, anchor.y - point.y)
    if (distance <= tolerance && distance < bestDistance) {
      best = anchor
      bestDistance = distance
    }
  })
  return best
}

const clampRectRadius = (rect: RectElement): void => {
  rect.radii = clampRectRadii(rect.radii, rect)
}

const applyAnchorDrag = (
  initial: EditorElement,
  anchor: EditorAnchor,
  pointer: Point,
  delta: Point,
  mirrorHandles: boolean,
): EditorElement => {
  const next = clone(initial)

  if (next.kind === 'path') {
    if (anchor.kind === 'c1' || anchor.kind === 'c2') {
      setPathHandle(
        next.commands,
        anchor.commandIndex ?? 0,
        anchor.kind,
        pointer.x,
        pointer.y,
        mirrorHandles,
      )
    } else {
      movePathAnchor(next.commands, anchor.commandIndex ?? 0, delta.x, delta.y)
    }
    return next
  }

  if (next.kind === 'circle') {
    if (anchor.kind === 'center') {
      next.cx = anchor.x + delta.x
      next.cy = anchor.y + delta.y
    } else {
      const radius = Math.hypot(pointer.x - next.cx, pointer.y - next.cy)
      next.r = Math.max(0.5, snapPoint({ x: radius, y: 0 }).x)
    }
    return next
  }

  if (next.kind === 'rect') {
    if (anchor.kind === 'radius' && anchor.corner !== undefined) {
      const directions = [
        { x: 1, y: 1 },
        { x: -1, y: 1 },
        { x: -1, y: -1 },
        { x: 1, y: -1 },
      ]
      const direction = directions[anchor.corner] ?? { x: 1, y: 1 }
      const startRadius = initial.kind === 'rect' ? (rectRadii(initial)[anchor.corner] ?? 0) : 0
      // The handle is inset from the corner by the current radius, so pulling it
      // further out (against the inset direction) makes the corner rounder.
      const raw =
        startRadius +
        ((pointer.x - anchor.x) * direction.x +
          (pointer.y - anchor.y) * direction.y) /
          2
      const limit = Math.min(RECT_RADIUS_MAX, next.width / 2, next.height / 2)
      const radii = [...next.radii] as RectRadii
      radii[anchor.corner] = clamp(Math.round(raw * 2) / 2, 0, limit)
      next.radii = radii
      return next
    }

    const start = {
      x: next.x,
      y: next.y,
      width: next.width,
      height: next.height,
    }
    const corners = [
      { x: start.x, y: start.y },
      { x: start.x + start.width, y: start.y },
      { x: start.x + start.width, y: start.y + start.height },
      { x: start.x, y: start.y + start.height },
    ]
    const index = anchor.corner ?? 0
    const moving = corners[index]
    if (!moving) return next
    const opposite = corners[(index + 2) % 4]
    if (!opposite) return next
    const dragged = { x: moving.x + delta.x, y: moving.y + delta.y }
    next.x = Math.min(dragged.x, opposite.x)
    next.y = Math.min(dragged.y, opposite.y)
    next.width = Math.max(0.5, Math.abs(dragged.x - opposite.x))
    next.height = Math.max(0.5, Math.abs(dragged.y - opposite.y))
    clampRectRadius(next)
    return next
  }

  if (anchor.id === 'a') {
    next.x1 = anchor.x + delta.x
    next.y1 = anchor.y + delta.y
  } else {
    next.x2 = anchor.x + delta.x
    next.y2 = anchor.y + delta.y
  }
  return next
}

const shiftPath = (commands: PathCommand[], dx: number, dy: number): void => {
  commands.forEach((command) => {
    if (command.type === 'Z') return
    if (command.type === 'A') {
      if (command.params.length >= 7) {
        command.params[5] = (command.params[5] ?? 0) + dx
        command.params[6] = (command.params[6] ?? 0) + dy
      }
      return
    }
    for (let i = 0; i + 1 < command.params.length; i += 2) {
      command.params[i] = (command.params[i] ?? 0) + dx
      command.params[i + 1] = (command.params[i + 1] ?? 0) + dy
    }
  })
}

const shiftElement = (
  initial: EditorElement,
  dx: number,
  dy: number,
): EditorElement => {
  const next = clone(initial)
  if (next.kind === 'circle') {
    next.cx += dx
    next.cy += dy
  } else if (next.kind === 'rect') {
    next.x += dx
    next.y += dy
  } else if (next.kind === 'line') {
    next.x1 += dx
    next.y1 += dy
    next.x2 += dx
    next.y2 += dy
  } else if (next.kind === 'path') {
    shiftPath(next.commands, dx, dy)
  }
  return next
}

/** Bounding box of a group of elements, in canvas units. */
const unionBounds = (
  list: EditorElement[],
): { x: number; y: number; width: number; height: number } | null => {
  let left = Number.POSITIVE_INFINITY
  let top = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  list.forEach((entry) => {
    const box = store.boundsOf(entry)
    if (!box) return
    left = Math.min(left, box.x)
    top = Math.min(top, box.y)
    right = Math.max(right, box.x + box.width)
    bottom = Math.max(bottom, box.y + box.height)
  })
  if (!Number.isFinite(left)) return null
  return { x: left, y: top, width: right - left, height: bottom - top }
}

const sameBox = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean =>
  Math.abs(a.x - b.x) < 1e-6 &&
  Math.abs(a.y - b.y) < 1e-6 &&
  Math.abs(a.width - b.width) < 1e-6 &&
  Math.abs(a.height - b.height) < 1e-6

/** Smart-snap candidates: artboard edges + centre, then every other object. */
const snapLines = (excludeIds: string[]): { x: number[]; y: number[] } => {
  const x = [0, CANVAS / 2, CANVAS]
  const y = [0, CANVAS / 2, CANVAS]
  elements.value.forEach((element) => {
    if (excludeIds.includes(element.id) || isHidden(element)) return
    const box = store.boundsOf(element)
    if (!box) return
    x.push(box.x, box.x + box.width / 2, box.x + box.width)
    y.push(box.y, box.y + box.height / 2, box.y + box.height)
  })
  return { x, y }
}

/** Closest pairing between the moving bbox edges/centre and a snap line. */
const closestSnap = (
  edges: number[],
  lines: number[],
  tolerance: number,
): { shift: number; line: number } | null => {
  let best: { shift: number; line: number } | null = null
  edges.forEach((edge) => {
    lines.forEach((line) => {
      const shift = line - edge
      if (Math.abs(shift) > tolerance) return
      if (!best || Math.abs(shift) < Math.abs(best.shift)) {
        best = { shift, line }
      }
    })
  })
  return best
}

/**
 * Snaps a move delta to the smart guides, axis by axis. Grid snapping already
 * happened on the pointer, so a free axis simply keeps its grid-snapped delta
 * when no line is close enough.
 */
const snapMove = (
  current: MoveDrag,
  delta: Point,
  axes: { x: boolean; y: boolean },
): { delta: Point; guides: { x: number | null; y: number | null } } => {
  const box = unionBounds(current.initial)
  if (!box) return { delta, guides: { x: null, y: null } }
  const lines = snapLines(current.initial.map((entry) => entry.id))
  const tolerance = screen(6)
  const xSnap = axes.x
    ? closestSnap(
        [box.x + delta.x, box.x + box.width / 2 + delta.x, box.x + box.width + delta.x],
        lines.x,
        tolerance,
      )
    : null
  const ySnap = axes.y
    ? closestSnap(
        [box.y + delta.y, box.y + box.height / 2 + delta.y, box.y + box.height + delta.y],
        lines.y,
        tolerance,
      )
    : null
  return {
    delta: {
      x: delta.x + (xSnap?.shift ?? 0),
      y: delta.y + (ySnap?.shift ?? 0),
    },
    guides: { x: xSnap ? xSnap.line : null, y: ySnap ? ySnap.line : null },
  }
}

/** Shift locks a move to its dominant axis. */
const lockAxis = (delta: Point): 'x' | 'y' | null => {
  if (Math.abs(delta.x) === Math.abs(delta.y)) return null
  return Math.abs(delta.x) > Math.abs(delta.y) ? 'x' : 'y'
}

const capturePointer = (event: PointerEvent): void => {
  activePointer = event.pointerId
  stage.value?.setPointerCapture(event.pointerId)
}

const releasePointer = (): void => {
  if (activePointer !== null && stage.value?.hasPointerCapture(activePointer)) {
    stage.value.releasePointerCapture(activePointer)
  }
  activePointer = null
}

const addToSelection = (ids: string[]): void => {
  store.selectMany(
    ids.filter((id) => {
      const element = elementById(id)
      return element !== undefined && !isHidden(element) && !isLocked(element)
    }),
    true,
  )
}

/** Starts dragging the current selection (or its Alt+drag copies later). */
const beginMove = (event: PointerEvent, raw: Point, point: Point): void => {
  // Locked layers travel with the selection but never move with it.
  const initial = selectedElements.value
    .filter((entry) => !isLocked(entry) && !isHidden(entry))
    .map(clone)
  if (!initial.length) return
  drag.value = {
    kind: 'move',
    start: point,
    press: raw,
    client: { x: event.clientX, y: event.clientY },
    initial,
    // A plain click must not duplicate: the copy is made on the first delta.
    duplicate: event.altKey,
    snapshotted: false,
  }
  capturePointer(event)
}

const onPointerDown = (event: PointerEvent): void => {
  // The stage owns the pointer, so it may own the keyboard shortcuts too.
  stage.value?.focus({ preventScroll: true })
  if (event.button !== 0) return
  // Space turns the pointer into a pan, exactly like Figma's hand tool.
  if (spaceDown.value) {
    drag.value = {
      kind: 'pan',
      startClient: { x: event.clientX, y: event.clientY },
      startPan: { ...pan.value },
    }
    capturePointer(event)
    return
  }
  const raw = toUnits(event)
  const point = snapPoint(raw)

  if (tool.value === 'pen') {
    const first = penPoints.value[0]
    if (
      first &&
      penPoints.value.length > 1 &&
      Math.hypot(first.x - point.x, first.y - point.y) <= screen(8)
    ) {
      store.penFinish(true)
      penEndedAt = performance.now()
      return
    }
    // A double-click sends a second click to the same snapped point; keep one.
    const last = penPoints.value[penPoints.value.length - 1]
    if (last && last.x === point.x && last.y === point.y) return
    store.penAddPoint({ x: point.x, y: point.y })
    // Compare against the raw press position: `point` is snapped, so a click
    // that never moves would otherwise look like a multi-pixel drag.
    drag.value = { kind: 'pen', index: penPoints.value.length - 1, start: raw }
    capturePointer(event)
    return
  }

  if (tool.value === 'line' || tool.value === 'rect' || tool.value === 'circle') {
    drag.value = { kind: 'draw', start: point, current: point }
    capturePointer(event)
    return
  }

  const anchor = hitAnchor(raw)
  const element = selected.value
  // In point-edit mode a point under the cursor always wins over a corner of
  // the multi-point frame, so picking a hull vertex never turns into a resize.
  const objectHandle = vectorEditing.value && anchor ? null : handleAt(raw)
  if (objectHandle && bounds.value) {
    // While editing points the frame belongs to the picked points, not to the
    // object: scaling them is the point-mode equivalent of resizing a box.
    if (vectorEditing.value) {
      const path = store.editingPath
      const indices = selectedPoints.value.map((entry) => entry.index)
      if (path && indices.length > 1) {
        // No snapshot on press: a click without movement keeps undo untouched.
        drag.value = {
          kind: 'points-resize',
          handle: objectHandle.id,
          start: point,
          bounds: { ...bounds.value },
          initial: clone(path),
          indices,
          snapshotted: false,
        }
        capturePointer(event)
        return
      }
    } else if (element) {
      drag.value = {
        kind: 'resize',
        handle: objectHandle.id,
        start: point,
        bounds: { ...bounds.value },
        initial: selectedElements.value.map(clone),
        snapshotted: false,
      }
      capturePointer(event)
      return
    }
  }

  if (anchor && element) {
    if (vectorEditing.value) stage.value?.classList.add('is-point-dragging')
    // Dragging an already multi-picked point keeps the point selection.
    if (!selectedAnchorIds.value.includes(anchor.id)) {
      if (vectorEditing.value && event.shiftKey && anchor.kind === 'end') {
        store.selectAnchors([anchor.id], true)
      } else {
        store.selectAnchor(anchor.id)
      }
    }
    // Touching a corner handle reveals the per-corner fields, like Figma.
    if (anchor.kind === 'radius') store.setCornerFieldsVisible(true)
    if (vectorEditing.value) hoverCursor.value = POINT_CURSOR
    drag.value = {
      kind: 'anchor',
      anchor,
      start: point,
      initial: clone(element),
      snapshotted: false,
    }
    capturePointer(event)
    return
  }

  const target = event.target as Element | null
  const holder = target?.closest('[data-element-id]') as HTMLElement | null
  const id = holder?.dataset.elementId
  const picked = elementById(id ?? null)
  if (id && picked && !isLocked(picked) && !isHidden(picked)) {
    if (!selectedIds.value.includes(id)) {
      if (event.shiftKey) addToSelection([id])
      else store.select(id)
    }
    beginMove(event, raw, point)
    return
  }

  // Once selected, anywhere inside the object drags it, even without a fill.
  // While editing points the interior is left free for point marquees.
  if (
    !vectorEditing.value &&
    !selectionLocked.value &&
    selected.value &&
    bounds.value &&
    insideBox(raw, bounds.value)
  ) {
    beginMove(event, raw, point)
    return
  }

  drag.value = {
    kind: 'marquee',
    // Marquee is a cursor measurement: snapping would shrink it to the grid and
    // stop it from selecting what the user actually swept over.
    start: raw,
    current: raw,
    additive: event.shiftKey,
  }
  capturePointer(event)
}

const insideBox = (
  point: Point,
  box: { x: number; y: number; width: number; height: number },
): boolean =>
  point.x >= box.x &&
  point.x <= box.x + box.width &&
  point.y >= box.y &&
  point.y <= box.y + box.height

const onPointerMove = (event: PointerEvent): void => {
  const raw = toUnits(event)
  const point = snapPoint(raw)
  const current = drag.value

  // A release the stage never heard (fast click, lost capture, leaving the
  // window) must not leave the resize stuck under the cursor.
  if (current && event.pointerType === 'mouse' && event.buttons === 0) {
    finishDrag()
    return
  }

  if (current?.kind === 'pan') {
    const step = Math.max(scale.value, 0.01)
    pan.value = clampPan({
      x: current.startPan.x + (event.clientX - current.startClient.x) / step,
      y: current.startPan.y + (event.clientY - current.startClient.y) / step,
    })
    return
  }

  if (tool.value === 'pen' && (!current || current.kind !== 'pen')) {
    penCursor.value = point
  }

  if (!current) {
    if (tool.value === 'select' && event.pointerType === 'mouse') {
      const holder = (event.target as Element | null)?.closest(
        '[data-element-id]',
      ) as HTMLElement | null
      hoverId.value = holder?.dataset.elementId ?? null
      hoverCursor.value = cursorForPoint(raw)
    }
    return
  }

  if (current.kind === 'draw') {
    current.current = point
    return
  }

  if (current.kind === 'pen') {
    const distance = Math.hypot(raw.x - current.start.x, raw.y - current.start.y)
    // 4 CSS px of slop keeps a plain click from sprouting tangent handles.
    if (pixels(distance) > 4) {
      store.setPenHandle(current.index, raw)
    }
    penCursor.value = null
    return
  }

  if (current.kind === 'resize') {
    const target = resizeBounds(
      current,
      snapPoint(raw),
      event.shiftKey || sizeLinked.value,
      event.altKey,
    )
    // Snapshot on the first real delta: pressing a handle alone changes nothing.
    if (!current.snapshotted && sameBox(target, current.bounds)) return
    if (!current.snapshotted) {
      store.snapshot()
      current.snapshotted = true
    }
    store.applyResizeSelection(current.initial, current.bounds, target)
    return
  }

  if (current.kind === 'points-resize') {
    const target = resizeBounds(
      current,
      snapPoint(raw),
      event.shiftKey || sizeLinked.value,
      event.altKey,
      // Points can sit much closer than 1 unit; keep the same handle logic but
      // allow the hull to stay small.
      0.01,
    )
    if (!current.snapshotted && sameBox(target, current.bounds)) return
    if (!current.snapshotted) {
      store.snapshot()
      current.snapshotted = true
    }
    store.applyPointsResize(current.initial, current.indices, current.bounds, target)
    return
  }

  if (current.kind === 'marquee') {
    current.current = raw
    return
  }

  const delta = { x: point.x - current.start.x, y: point.y - current.start.y }

  if (current.kind === 'anchor') {
    const handleLike =
      current.anchor.kind === 'c1' ||
      current.anchor.kind === 'c2' ||
      current.anchor.kind === 'radius'
    const moved = handleLike
      ? raw.x !== current.start.x || raw.y !== current.start.y
      : delta.x !== 0 || delta.y !== 0
    if (!moved) return
    if (!current.snapshotted) {
      store.snapshot()
      current.snapshotted = true
    }
  }

  if (current.kind === 'move') {
    const travel = Math.hypot(raw.x - current.press.x, raw.y - current.press.y)
    // A click must neither move, copy nor snapshot anything.
    if (pixels(travel) < 1.5) return
    if (current.duplicate && !current.snapshotted) {
      // Alt+drag copies on the first real delta, so the originals stay put.
      store.duplicateSelected()
      current.initial = selectedElements.value.map(clone)
      current.duplicate = false
      // duplicateSelected already pushed the history snapshot for this step.
      current.snapshotted = true
    }
    if (!current.snapshotted) {
      store.snapshot()
      current.snapshotted = true
    }
    const locked = event.shiftKey ? lockAxis(delta) : null
    const move = { ...delta }
    if (locked === 'x') move.y = 0
    if (locked === 'y') move.x = 0
    const snapped = snap.value
      ? snapMove(current, move, { x: locked !== 'x', y: locked !== 'y' })
      : { delta: move, guides: { x: null, y: null } }
    snapGuides.value = snapped.guides
    current.initial.forEach((entry) => {
      store.updateElement(
        entry.id,
        shiftElement(entry, snapped.delta.x, snapped.delta.y),
      )
    })
    return
  }

  if (
    selectedAnchorIds.value.length > 1 &&
    current.anchor.kind === 'end' &&
    current.initial.kind === 'path'
  ) {
    const list = pathAnchors(current.initial.commands)
    const next = clone(current.initial)
    selectedAnchorIds.value.forEach((anchorId) => {
      const entry = list.find((candidate) => candidate.id === anchorId)
      if (!entry || entry.commandIndex === undefined) return
      movePathAnchor(next.commands, entry.commandIndex, delta.x, delta.y)
    })
    store.updateElement(next.id, next)
    return
  }

  const handleDrag =
    current.anchor.kind === 'c1' ||
    current.anchor.kind === 'c2' ||
    current.anchor.kind === 'radius'
  const next = applyAnchorDrag(
    current.initial,
    current.anchor,
    handleDrag ? raw : point,
    delta,
    !event.altKey,
  )
  store.updateElement(next.id, next)
}

const finishDraw = (): void => {
  const current = drag.value
  if (!current || current.kind !== 'draw') return
  const start = current.start
  const end = current.current
  const width = Math.abs(end.x - start.x)
  const height = Math.abs(end.y - start.y)

  if (tool.value === 'line') {
    if (Math.hypot(end.x - start.x, end.y - start.y) >= 1) {
      store.addLine(start.x, start.y, end.x, end.y)
    }
  } else if (tool.value === 'rect') {
    if (width >= 1 && height >= 1) {
      store.addRect(Math.min(start.x, end.x), Math.min(start.y, end.y), width, height)
    }
  } else {
    const radius = Math.hypot(end.x - start.x, end.y - start.y)
    if (radius >= 1) store.addCircle(start.x, start.y, radius)
  }
  drag.value = null
}

const finishMarquee = (current: MarqueeDrag): void => {
  const box = boxOf(current.start, current.current)
  const travelled = Math.hypot(
    current.current.x - current.start.x,
    current.current.y - current.start.y,
  )
  // A plain click clears the selection; a drag selects what it touches.
  if (pixels(travelled) < 3) {
    // A plain click clears points without leaving point editing.
    if (vectorEditing.value) {
      if (!current.additive) store.selectAnchor(null)
    } else if (!current.additive) {
      store.select(null)
    }
    return
  }

  if (vectorEditing.value) {
    const ids = visibleAnchors.value
      .filter((anchor) => anchor.kind === 'end')
      .filter((anchor) => insideBox(anchor, box))
      .map((anchor) => anchor.id)
    store.selectAnchors(ids, current.additive)
    return
  }

  // Hidden objects have no visible geometry to sweep; locked ones stay inert.
  const ids = visibleElements.value
    .filter((element) => !isLocked(element))
    .filter((element) => {
      const elementBox = store.boundsOf(element)
      if (!elementBox) return false
      return (
        elementBox.x + elementBox.width >= box.x &&
        elementBox.x <= box.x + box.width &&
        elementBox.y + elementBox.height >= box.y &&
        elementBox.y <= box.y + box.height
      )
    })
    .map((element) => element.id)
  store.selectMany(ids, current.additive)
}

/** Alt+click walks through the stacked objects under the cursor. */
const cycleSelectionAt = (client: Point): void => {
  const ids: string[] = []
  document.elementsFromPoint(client.x, client.y).forEach((hit) => {
    const holder = hit.closest('[data-element-id]') as HTMLElement | null
    const id = holder?.dataset.elementId
    if (id && !ids.includes(id)) ids.push(id)
  })
  if (ids.length < 2) return
  // `elementsFromPoint` is front to back, so the next one is the object below.
  const index = selected.value ? ids.indexOf(selected.value.id) : -1
  const next = ids[(index + 1) % ids.length]
  if (next) store.select(next)
}

/**
 * Ends whatever drag is running. Also used as a safety net for releases the
 * stage never hears (fast click, lost pointer capture, window left), so a
 * resize can never keep following the cursor after the button is up.
 */
const finishDrag = (): void => {
  stage.value?.classList.remove('is-point-dragging')
  hoverCursor.value = null
  snapGuides.value = { x: null, y: null }
  const current = drag.value
  if (!current) return
  if (current.kind === 'draw') finishDraw()
  if (current.kind === 'marquee') finishMarquee(current)
  // An Alt+click never drags: walk down the stack instead of copying.
  if (current.kind === 'move' && current.duplicate && !current.snapshotted) {
    cycleSelectionAt(current.client)
  }
  drag.value = null
  if (tool.value === 'pen') penCursor.value = null
  releasePointer()
}

const onPointerUp = (): void => {
  finishDrag()
}

const onWindowPointerEnd = (): void => {
  if (drag.value) finishDrag()
}

const onWindowBlur = (): void => {
  spaceDown.value = false
  if (drag.value) finishDrag()
}

/** Hit-tests the dblclick target; pointer capture can retarget it to the stage. */
const elementIdAt = (event: MouseEvent): string | null => {
  const direct = (event.target as Element | null)?.closest(
    '[data-element-id]',
  ) as HTMLElement | null
  if (direct?.dataset.elementId) return direct.dataset.elementId
  for (const hit of document.elementsFromPoint(event.clientX, event.clientY)) {
    const holder = hit.closest('[data-element-id]') as HTMLElement | null
    if (holder?.dataset.elementId) return holder.dataset.elementId
  }
  return null
}

const onDoubleClick = (event: MouseEvent): void => {
  // Pen: the double-click point is the final vertex; finish instead of adding
  // another point, and ignore the synthetic dblclick right after a close.
  if (tool.value === 'pen') {
    store.penFinish()
    penEndedAt = performance.now()
    return
  }
  if (performance.now() - penEndedAt < 400) return
  // In point editing, a double-click on the path adds a vertex; a double-click
  // elsewhere leaves point editing and selects whatever sits under the cursor.
  if (vectorEditId.value) {
    const id = elementIdAt(event)
    if (id && id !== vectorEditId.value) {
      store.exitVectorEdit()
      store.select(id)
      return
    }
    if (tool.value !== 'select') return
    // Only a double-click on the outline adds a vertex and stays; anywhere
    // else — including the empty interior of a closed path — leaves point
    // editing so the object is no longer trapped in its edit frame.
    if (!insertPointAt(event)) store.exitVectorEdit()
    return
  }
  // Outside point editing, any shape opens for point editing: paths, lines,
  // rects and circles are all converted (and restored if left untouched).
  if (tool.value !== 'select') return
  const id = elementIdAt(event)
  if (!id) return
  store.enterVectorEdit(id)
}

const insertPointAt = (event: MouseEvent): boolean => {
  const element = selected.value
  if (!element || element.kind !== 'path' || tool.value !== 'select') return false
  const point = toUnits(event)
  const tolerance = screen(8)

  let bestIndex = -1
  let bestDistance = tolerance
  for (let i = 0; i < element.commands.length - 1; i += 1) {
    const distance = distanceToSegment(element, i, point)
    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = i
    }
  }
  if (bestIndex < 0) return false
  store.insertPoint(bestIndex)
  return true
}

const distanceToSegment = (
  element: EditorElement,
  index: number,
  point: Point,
): number => {
  if (element.kind !== 'path') return Number.POSITIVE_INFINITY
  const commands = element.commands
  const from = commandEnd(commands, index)
  const next = commands[index + 1]
  if (!from || !next) return Number.POSITIVE_INFINITY

  if (next.type === 'L') {
    return pointSegmentDistance(point, from, {
      x: next.params[0] ?? 0,
      y: next.params[1] ?? 0,
    })
  }

  if (next.type === 'C') {
    const p0 = from
    const p1 = { x: next.params[0] ?? 0, y: next.params[1] ?? 0 }
    const p2 = { x: next.params[2] ?? 0, y: next.params[3] ?? 0 }
    const p3 = { x: next.params[4] ?? 0, y: next.params[5] ?? 0 }
    let best = Number.POSITIVE_INFINITY
    for (let step = 1; step <= 16; step += 1) {
      const t = step / 16
      const sample = cubicAt(p0, p1, p2, p3, t)
      best = Math.min(best, Math.hypot(sample.x - point.x, sample.y - point.y))
    }
    return best
  }

  return Number.POSITIVE_INFINITY
}

const commandEnd = (
  commands: PathCommand[],
  index: number,
): Point | null => {
  const command = commands[index]
  if (!command) return null
  if (command.type === 'C') {
    return { x: command.params[4] ?? 0, y: command.params[5] ?? 0 }
  }
  if (command.type === 'A') {
    return { x: command.params[5] ?? 0, y: command.params[6] ?? 0 }
  }
  if (command.type === 'Z') {
    for (let k = index - 1; k >= 0; k -= 1) {
      if (commands[k]?.type === 'M') {
        return { x: commands[k]?.params[0] ?? 0, y: commands[k]?.params[1] ?? 0 }
      }
    }
    return null
  }
  return { x: command.params[0] ?? 0, y: command.params[1] ?? 0 }
}

const pointSegmentDistance = (point: Point, from: Point, to: Point): number => {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const lengthSquared = dx * dx + dy * dy
  if (!lengthSquared) return Math.hypot(point.x - from.x, point.y - from.y)
  const t = clamp(
    ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared,
    0,
    1,
  )
  return Math.hypot(point.x - (from.x + t * dx), point.y - (from.y + t * dy))
}

const cubicAt = (p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point => {
  const mt = 1 - t
  const a = mt * mt * mt
  const b = 3 * mt * mt * t
  const c = 3 * mt * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

const isTyping = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null
  if (!element) return false
  const tag = element.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    element.isContentEditable
  )
}

/** Buttons and links outside the stage keep their own key handling. */
const isUiControl = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null
  const control = element?.closest('button, [role="button"], a') ?? null
  if (!control) return false
  return !stage.value?.contains(control)
}

/**
 * The canvas is the focused context unless a field or a control elsewhere
 * already owns the focus. An unfocused page (body) still counts as the canvas,
 * so shortcuts keep working before the first click.
 */
const ownsKeyboard = (target: EventTarget | null): boolean => {
  if (isTyping(target) || isUiControl(target)) return false
  const active = document.activeElement as HTMLElement | null
  if (!active || active === document.body || active === document.documentElement) {
    return true
  }
  return stage.value?.contains(active) ?? false
}

/** Rolls an in-flight drag back, undoing the snapshot the drag pushed. */
const cancelDrag = (): void => {
  const current = drag.value
  if (!current) return
  const snapshotted = 'snapshotted' in current ? current.snapshotted : false
  drag.value = null
  snapGuides.value = { x: null, y: null }
  hoverCursor.value = null
  stage.value?.classList.remove('is-point-dragging')
  if (tool.value === 'pen') penCursor.value = null
  releasePointer()
  // The drag's own snapshot makes the rollback a single, clean history step.
  if (snapshotted) store.undo()
}

const onKeyUp = (event: KeyboardEvent): void => {
  if (event.code === 'Space') spaceDown.value = false
}

const TOOL_KEYS: Record<string, 'select' | 'pen' | 'line' | 'rect' | 'circle'> = {
  v: 'select',
  p: 'pen',
  l: 'line',
  r: 'rect',
  c: 'circle',
}

const onKeyDown = (event: KeyboardEvent): void => {
  // Typing stays in the field and a toolbar button keeps its own keys: both
  // mean the canvas is not the focused context.
  if (!ownsKeyboard(event.target)) return
  const meta = event.metaKey || event.ctrlKey

  if (meta && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) store.redo()
    else store.undo()
    return
  }
  if (meta && event.key.toLowerCase() === 'y') {
    event.preventDefault()
    store.redo()
    return
  }
  if (meta && event.key.toLowerCase() === 'd') {
    event.preventDefault()
    store.duplicateSelected()
    return
  }
  if (meta) return

  // Space is the temporary hand tool while the canvas has the focus.
  if (event.code === 'Space') {
    event.preventDefault()
    spaceDown.value = true
    return
  }

  if (event.key === 'Escape') {
    // A running drag consumes Escape: cancel it and restore the pre-drag state.
    if (drag.value) {
      event.preventDefault()
      event.stopImmediatePropagation()
      cancelDrag()
      return
    }
    if (tool.value === 'pen') {
      event.preventDefault()
      event.stopImmediatePropagation()
      store.penFinish()
      store.setTool('select')
      return
    }
    // Step out one level at a time: point → point-edit mode → object → shell.
    if (vectorEditId.value) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (selectedAnchorIds.value.length || selectedAnchorId.value) {
        store.selectAnchor(null)
      } else {
        store.exitVectorEdit()
      }
      return
    }
    if (selectedIds.value.length) {
      event.preventDefault()
      event.stopImmediatePropagation()
      store.select(null)
      return
    }
    // A drawing tool is still armed, so Escape stays inside the canvas.
    if (tool.value !== 'select') {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    // Nothing left to cancel: hand the key back so the shell can close.
    emit('request-close')
    return
  }
  if (event.key === 'Enter' && tool.value === 'pen') {
    event.preventDefault()
    store.penFinish()
    return
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    const anchorId = selectedAnchorId.value
    const anchor = anchors.value.find((entry) => entry.id === anchorId)
    // Vertices only belong to point editing: a leftover anchor id must never
    // swallow Delete while the whole object is selected.
    if (
      vectorEditing.value &&
      anchor?.commandIndex !== undefined &&
      selected.value?.kind === 'path'
    ) {
      if (selectedAnchorIds.value.length > 1) store.deleteSelectedPoints()
      else store.deleteAnchor(anchor.commandIndex)
    } else {
      store.removeSelected()
    }
    return
  }
  const toolKey = TOOL_KEYS[event.key.toLowerCase()]
  if (toolKey) {
    store.penCancel()
    store.setTool(toolKey)
    return
  }
  const step = event.shiftKey ? 1 : event.altKey ? 0.1 : 0.5
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  }
  const move = moves[event.key]
  if (move) {
    event.preventDefault()
    // Locked objects stay put, exactly like they do for pointer drags.
    if (selectionLocked.value) return
    // In point editing the arrows nudge the selected points, not the object.
    if (vectorEditId.value && !selectedAnchorIds.value.length) return
    store.nudge(move[0], move[1])
  }
}

const measure = (): void => {
  const rect = svg.value?.getBoundingClientRect()
  if (!rect?.width) return
  // The svg spans the padded viewport, so its width covers the artboard plus
  // its breathing room; the artboard scale follows from the viewBox size.
  // Its box is also the containing block the HTML chips are placed against.
  canvasScale.value = rect.width / VIEW_SIZE
  frameSize.value = { width: rect.width, height: rect.height }
}

/** Grab/grabbing wins while the hand tool is armed, otherwise hover cursors. */
const canvasCursor = computed(() => {
  if (drag.value?.kind === 'pan') return 'grabbing'
  if (spaceDown.value) return 'grab'
  return hoverCursor.value ?? undefined
})

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('pointerup', onWindowPointerEnd)
  window.addEventListener('pointercancel', onWindowPointerEnd)
  window.addEventListener('blur', onWindowBlur)
  measure()
  resizeObserver = new ResizeObserver(measure)
  if (svg.value) resizeObserver.observe(svg.value)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('pointerup', onWindowPointerEnd)
  window.removeEventListener('pointercancel', onWindowPointerEnd)
  window.removeEventListener('blur', onWindowBlur)
  resizeObserver?.disconnect()
})

const styleDefaults = computed(() => ({
  paint: paint.value,
  strokeWidth: strokeWidth.value,
  fillOpacity: fillOpacity.value,
  strokeOpacity: strokeOpacity.value,
}))

const resolvedStyle = (element: EditorElement) =>
  resolveElementStyle(element.style, styleDefaults.value)

const elementStyleVars = (element: EditorElement) => {
  const style = resolvedStyle(element)
  return {
    '--fill': substituteCurrentColor(style.fill, fillColor.value),
    '--stroke': substituteCurrentColor(style.stroke, strokeColor.value),
    '--stroke-width': style.strokeWidth,
    '--linecap': style.strokeLinecap,
    '--linejoin': style.strokeLinejoin,
    '--opacity': style.opacity,
    '--stroke-opacity': style.strokeOpacity,
    '--fill-opacity': style.fillOpacity,
  }
}

const elementClass = (id: string): string => {
  const element = elementById(id)
  return [
    'element',
    selected.value?.id === id ? 'is-selected' : '',
    hoverId.value === id ? 'is-hover' : '',
    element && resolvedStyle(element).fill !== 'none' ? 'has-fill' : '',
    element && isLocked(element) ? 'is-locked' : '',
  ]
    .filter(Boolean)
    .join(' ')
}
</script>

<template>
  <div
    ref="stage"
    class="edit-canvas"
    tabindex="0"
    :class="[
      `tool-${tool}`,
      { 'is-object-mode': showObjectHandles, 'is-filled': paint === 'fill' },
    ]"
    :style="{
      cursor: canvasCursor,
      '--point-cursor': POINT_CURSOR,
      '--draft-color': paint === 'fill' ? fillColor : strokeColor,
    }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @pointerleave="onPointerLeave"
    @dblclick="onDoubleClick"
    @wheel.prevent="onWheel"
    @contextmenu.prevent
  >
    <div class="canvas-frame">
      <svg
        ref="svg"
        class="edit-svg"
        :viewBox="viewBox"
        aria-label="Edit canvas, 24 by 24 units"
      >
        <!-- Pan and zoom live here, so every child keeps working in units. -->
        <g class="viewport" :transform="viewportTransform">
          <rect
            class="canvas-bg"
            :x="VIEW_MIN"
            :y="VIEW_MIN"
            :width="VIEW_SIZE"
            :height="VIEW_SIZE"
          />

          <path
            v-if="showGrid"
            class="grid"
            :d="gridPath"
            :style="{ strokeWidth: screen(0.8) }"
          />

          <g v-if="showGuides" class="guides">
            <!-- Centre cross and the safe-area circles: the icon design spec's
                 construction guides, independent of the pixel grid. -->
            <line
              x1="0"
              y1="12"
              x2="24"
              y2="12"
              :style="{ strokeWidth: screen(0.8) }"
            />
            <line
              x1="12"
              y1="0"
              x2="12"
              y2="24"
              :style="{ strokeWidth: screen(0.8) }"
            />
            <circle
              cx="12"
              cy="12"
              r="12"
              :style="{ strokeWidth: screen(0.8) }"
            />
            <rect
              x="0"
              y="0"
              width="24"
              height="24"
              rx="2"
              :style="{ strokeWidth: screen(0.8) }"
            />
            <circle
              cx="12"
              cy="12"
              r="9"
              :style="{ strokeWidth: screen(0.8) }"
            />
          </g>

          <text
            v-if="!visibleElements.length"
            class="empty-hint"
            x="12"
            y="12"
            :style="{ fontSize: screen(13) }"
          >
            Draw on the grid
          </text>

          <g
            v-for="element in visibleElements"
            :key="element.id"
            :data-element-id="element.id"
            :class="elementClass(element.id)"
            :style="elementStyleVars(element)"
          >
            <EditElement :element="element" />
          </g>

          <!-- A faint copy of whatever sits under the cursor, so overlaps are
               readable before a click. -->
          <g
            v-if="hoveredElement"
            class="hover-outline"
            :style="{ strokeWidth: screen(1.4) }"
          >
            <EditElement :element="hoveredElement" />
          </g>

          <!-- Outlines live above every object, like the selection frame, so an
               upper layer can never hide the selected path. -->
          <g
            v-for="element in outlinedElements"
            :key="`outline-${element.id}`"
            class="selection-outline"
            :style="{ strokeWidth: screen(2) }"
          >
            <EditElement :element="element" />
          </g>

          <g v-if="draft" class="draft">
            <EditElement :element="draft" />
          </g>

          <g v-if="tool === 'pen' && penPoints.length" class="pen-draft">
            <path :d="penPreview" />
            <line
              v-for="line in penHandleLines"
              :key="line.id"
              :x1="line.x1"
              :y1="line.y1"
              :x2="line.x2"
              :y2="line.y2"
              class="handle-line"
              :style="{ strokeWidth: screen(1) }"
            />
            <circle
              v-for="(entry, index) in penPoints"
              :key="`point-${index}`"
              class="pen-point"
              :class="{ 'is-active': index === penPoints.length - 1 }"
              :cx="entry.x"
              :cy="entry.y"
              :r="screen(3.5)"
              :style="{ strokeWidth: screen(1.25) }"
            />
            <circle
              v-for="(handle, index) in penHandleDots"
              :key="`handle-${index}`"
              class="anchor handle pen-handle"
              :cx="handle.x"
              :cy="handle.y"
              :r="screen(3.5)"
              :style="{ strokeWidth: screen(1.25) }"
            />
          </g>

          <rect
            v-if="marqueePreview"
            class="marquee"
            :x="marqueePreview.x"
            :y="marqueePreview.y"
            :width="marqueePreview.width"
            :height="marqueePreview.height"
            :style="{ strokeWidth: screen(1) }"
          />

          <g v-if="showResizeBox && bounds" class="object-box">
            <rect
              class="object-frame"
              :x="bounds.x"
              :y="bounds.y"
              :width="bounds.width"
              :height="bounds.height"
              :style="{ strokeWidth: screen(1) }"
            />
            <rect
              v-for="handle in objectHandles"
              :key="`object-${handle.id}`"
              class="object-handle"
              :data-handle="handle.id"
              :x="handle.x - screen(3.5)"
              :y="handle.y - screen(3.5)"
              :width="screen(7)"
              :height="screen(7)"
              :style="{ strokeWidth: screen(1) }"
            />
          </g>

          <g v-if="selected && visibleAnchors.length" class="anchors">
            <line
              v-for="line in handleLines"
              :key="`line-${line.id}`"
              :x1="line.x1"
              :y1="line.y1"
              :x2="line.x2"
              :y2="line.y2"
              class="handle-line"
              :style="{ strokeWidth: screen(1) }"
            />
            <template v-for="anchor in visibleAnchors" :key="anchor.id">
              <rect
                v-if="anchor.kind === 'c1' || anchor.kind === 'c2'"
                class="anchor handle"
                :class="{ 'is-picked': anchor.id === selectedAnchorId }"
                :x="anchor.x - screen(3.6)"
                :y="anchor.y - screen(3.6)"
                :width="screen(7.2)"
                :height="screen(7.2)"
                :transform="`rotate(45 ${anchor.x} ${anchor.y})`"
                :style="{ strokeWidth: screen(1) }"
              />
              <circle
                v-else-if="anchor.kind === 'center'"
                class="anchor center"
                :class="{ 'is-picked': anchor.id === selectedAnchorId }"
                :cx="anchor.x"
                :cy="anchor.y"
                :r="screen(5)"
                :style="{ strokeWidth: screen(1.25) }"
              />
              <circle
                v-else-if="anchor.kind === 'radius'"
                class="anchor radius"
                :class="{ 'is-picked': anchor.id === selectedAnchorId }"
                :cx="anchor.x"
                :cy="anchor.y"
                :r="screen(3.5)"
                :style="{ strokeWidth: screen(1.25) }"
              />
              <circle
                v-else
                class="anchor"
                :class="{
                  'is-picked': anchor.id === selectedAnchorId,
                  'is-multi':
                    anchor.id !== selectedAnchorId &&
                    selectedAnchorIds.includes(anchor.id),
                }"
                :cx="anchor.x"
                :cy="anchor.y"
                :r="screen(5.5)"
                :style="{ strokeWidth: screen(1.5) }"
              />
            </template>
          </g>

          <g v-if="snapGuideMarks.length" class="snap-guides">
            <line
              v-for="mark in snapGuideMarks"
              :key="mark.id"
              :x1="mark.axis === 'x' ? mark.value : 0"
              :y1="mark.axis === 'x' ? 0 : mark.value"
              :x2="mark.axis === 'x' ? mark.value : 24"
              :y2="mark.axis === 'x' ? 24 : mark.value"
              :style="{ strokeWidth: screen(1) }"
            />
          </g>
        </g>
      </svg>

      <div
        v-if="showResizeBox && bounds"
        class="size-chip"
        :style="sizeChipStyle"
      >
        {{ sizeChipText }}
      </div>

      <!-- Unobtrusive viewport read-out; the canvas itself stays the hero. -->
      <div class="zoom-chip" @pointerdown.stop @dblclick.stop>
        <span class="zoom-value">{{ zoomPercent }}</span>
        <button type="button" class="zoom-fit" @click="fitView">Fit</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.edit-canvas {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 12px;
  touch-action: none;
  user-select: none;
}

.edit-canvas:focus {
  outline: none;
}

/* Only keyboard focus earns the ring; a pointer click never shows it. */
.edit-canvas:focus-visible {
  outline: 2px solid #0d99ff;
  outline-offset: 2px;
}

/* The frame owns the chrome, so the canvas keeps breathing room on every
   side and edge handles are never clipped by the panel. */
.canvas-frame {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.tool-pen,
.tool-line,
.tool-rect,
.tool-circle {
  cursor: crosshair;
}

.edit-svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.canvas-bg {
  fill: var(--paper-card);
}

.grid {
  fill: none;
  stroke: rgba(27, 26, 22, 0.08);
  stroke-width: 0.06;
  pointer-events: none;
}

/* Construction guides: centre cross, the artboard square, and the safe-area
   circles — the icon design spec's reference geometry. */
.guides {
  fill: none;
  stroke: rgba(27, 26, 22, 0.14);
  pointer-events: none;
}

.empty-hint {
  fill: var(--muted);
  font-family: var(--font-ui);
  letter-spacing: 0.02em;
  text-anchor: middle;
  dominant-baseline: middle;
  opacity: 0.55;
  pointer-events: none;
}

.element {
  fill: var(--fill, none);
  stroke: var(--stroke, var(--ink));
  stroke-width: var(--stroke-width, 2);
  stroke-linecap: var(--linecap, round);
  stroke-linejoin: var(--linejoin, round);
  opacity: var(--opacity, 1);
  stroke-opacity: var(--stroke-opacity, 1);
  fill-opacity: var(--fill-opacity, 1);
  /* Unfilled objects are only clickable on their stroke, so stacked shapes
     that have no fill let clicks fall through to the layer below. */
  pointer-events: stroke;
  /* Cursor comes from the canvas so edge-resize cursors win over the object. */
  cursor: inherit;
}

.is-filled .element,
.element.has-fill {
  pointer-events: visiblePainted;
}

/* Locked layers stay as context but never take a click. */
.element.is-locked {
  opacity: 0.45;
  pointer-events: none;
}

/* New shapes preview in the inspector colour, not the UI accent. */
.draft,
.pen-draft {
  fill: none;
  stroke: var(--draft-color, var(--accent));
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}

.pen-point {
  fill: var(--paper-card);
  stroke: var(--accent);
}

.pen-point.is-active {
  fill: var(--accent);
}

.pen-handle {
  fill: var(--paper-card);
}

.object-frame {
  fill: none;
  stroke: #0d99ff;
  pointer-events: none;
}

/* A selected object keeps a blue outline over its own paint, so the path is
   legible in both object selection and point editing. */
.selection-outline {
  fill: none;
  stroke: #0d99ff;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}

/* Faint copy of the object under the cursor, so overlaps read before a click. */
.hover-outline {
  fill: none;
  stroke: #0d99ff;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.45;
  pointer-events: none;
}

.marquee {
  fill: rgba(13, 153, 255, 0.08);
  stroke: #0d99ff;
  pointer-events: none;
}

.anchor.is-multi {
  fill: #0d99ff;
  stroke: #0d99ff;
}

/* The per-corner radius dots are part of the object selection UI. */
.is-object-mode .anchor.radius {
  stroke: #0d99ff;
}

.object-handle {
  fill: var(--paper-raised, #ffffff);
  stroke: #0d99ff;
}

.object-handle[data-handle='n'],
.object-handle[data-handle='s'] {
  cursor: ns-resize;
}

.object-handle[data-handle='e'],
.object-handle[data-handle='w'] {
  cursor: ew-resize;
}

.object-handle[data-handle='nw'],
.object-handle[data-handle='se'] {
  cursor: nwse-resize;
}

.object-handle[data-handle='ne'],
.object-handle[data-handle='sw'] {
  cursor: nesw-resize;
}

.size-chip {
  position: absolute;
  z-index: 4;
  transform: translate(-50%, 0);
  padding: 3px 6px;
  border-radius: 4px;
  background: #0d99ff;
  color: #fff;
  font-family: var(--font-ui);
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  white-space: nowrap;
  pointer-events: none;
}

/* Viewport read-out: small, quiet, always above the artboard. */
.zoom-chip {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--paper-raised, #ffffff);
  box-shadow: 0 1px 2px rgba(27, 26, 22, 0.08);
  font-family: var(--font-ui);
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.zoom-fit {
  padding: 1px 5px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  font: inherit;
  font-weight: 600;
  color: var(--accent);
  cursor: pointer;
}

.zoom-fit:hover {
  background: rgba(13, 153, 255, 0.1);
}

.zoom-fit:focus-visible {
  outline: 2px solid #0d99ff;
  outline-offset: 1px;
}

/* Pink alignment guides appear only while a move is snapped. */
.snap-guides {
  pointer-events: none;
}

.snap-guides line {
  stroke: #f24e8c;
}

.anchors {
  pointer-events: none;
}

.anchor {
  fill: var(--paper-card);
  stroke: var(--accent);
}

.anchor.handle {
  fill: var(--accent);
  stroke: var(--paper-card);
}

.anchor.center {
  fill: transparent;
}

.anchor.radius {
  fill: var(--paper-card);
}

.anchor.is-picked {
  fill: var(--accent);
}

.handle-line {
  stroke: var(--accent);
  opacity: 0.6;
}
</style>
