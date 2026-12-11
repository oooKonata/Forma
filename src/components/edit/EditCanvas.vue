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
  moved: boolean
}

interface DrawDrag {
  kind: 'draw'
  start: Point
  current: Point
}

interface MoveDrag {
  kind: 'move'
  start: Point
  /** Every object that takes part in the drag (multi selection moves together). */
  initial: EditorElement[]
  moved: boolean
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
}

interface PointsResizeDrag {
  kind: 'points-resize'
  handle: ResizeHandleId
  start: Point
  bounds: { x: number; y: number; width: number; height: number }
  initial: PathElement
  indices: number[]
}

interface MarqueeDrag {
  kind: 'marquee'
  start: Point
  current: Point
  additive: boolean
}

type Drag =
  | AnchorDrag
  | DrawDrag
  | MarqueeDrag
  | MoveDrag
  | PenDrag
  | PointsResizeDrag
  | ResizeDrag

const store = useEditStore()
const {
  elements,
  selected,
  anchors,
  tool,
  penPoints,
  penCursor,
  strokeWidth,
  color,
  paint,
  snap,
  snapStep,
  showGrid,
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
let resizeObserver: ResizeObserver | null = null

const CANVAS = 24

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

const toUnits = (event: PointerEvent | MouseEvent): Point => {
  const rect = svg.value?.getBoundingClientRect()
  if (!rect || !rect.width) return { x: 0, y: 0 }
  return {
    x: ((event.clientX - rect.left) / rect.width) * CANVAS,
    y: ((event.clientY - rect.top) / rect.height) * CANVAS,
  }
}

const scale = computed(() => canvasScale.value)

/** Converts a screen-pixel measurement into canvas units. */
const screen = (pixels: number): number => pixels / Math.max(scale.value, 0.01)

const snapPoint = (point: Point): Point => {
  const step = snap.value ? snapStep.value : 0
  const snapValue = (value: number): number =>
    step ? Math.round(value / step) * step : value
  return {
    x: clamp(snapValue(point.x), 0, CANVAS),
    y: clamp(snapValue(point.y), 0, CANVAS),
  }
}

const gridPath = computed(() => {
  const out: string[] = []
  for (let i = 1; i < CANVAS; i += 1) {
    out.push(`M${i} 0V${CANVAS}`)
    out.push(`M0 ${i}H${CANVAS}`)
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

/** Object handles only exist while the whole shape (not points) is selected. */
const showObjectHandles = computed(
  () =>
    selected.value !== null && tool.value === 'select' && !vectorEditing.value,
)

/** Resize frame: the object box, or the hull of a multi-point selection. */
const showResizeBox = computed(
  () =>
    tool.value === 'select' &&
    bounds.value !== null &&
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
  const band = 10 / Math.max(scale.value, 0.01)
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
  return {
    left: `${(box.x + box.width / 2) * scale.value}px`,
    top: `${(box.y + box.height) * scale.value + 8}px`,
  }
})

const visibleAnchors = computed<EditorAnchor[]>(() => {
  const element = selected.value
  if (!element) return []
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
  let best: EditorAnchor | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  visibleAnchors.value.forEach((anchor) => {
    const pixels =
      anchor.kind === 'c1' || anchor.kind === 'c2' || anchor.kind === 'radius'
        ? 8
        : 10
    const tolerance = pixels / Math.max(scale.value, 0.01)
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

const onPointerDown = (event: PointerEvent): void => {
  if (event.button !== 0) return
  const raw = toUnits(event)
  const point = snapPoint(raw)

  if (tool.value === 'pen') {
    const first = penPoints.value[0]
    if (
      first &&
      penPoints.value.length > 1 &&
      Math.hypot(first.x - point.x, first.y - point.y) <=
        8 / Math.max(scale.value, 0.01)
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
    stage.value?.setPointerCapture(event.pointerId)
    return
  }

  if (tool.value === 'line' || tool.value === 'rect' || tool.value === 'circle') {
    drag.value = { kind: 'draw', start: point, current: point }
    stage.value?.setPointerCapture(event.pointerId)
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
        store.snapshot()
        drag.value = {
          kind: 'points-resize',
          handle: objectHandle.id,
          start: point,
          bounds: { ...bounds.value },
          initial: clone(path),
          indices,
        }
        stage.value?.setPointerCapture(event.pointerId)
        return
      }
    } else if (element) {
      store.snapshot()
      drag.value = {
        kind: 'resize',
        handle: objectHandle.id,
        start: point,
        bounds: { ...bounds.value },
        initial: selectedElements.value.map(clone),
      }
      stage.value?.setPointerCapture(event.pointerId)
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
      moved: false,
    }
    stage.value?.setPointerCapture(event.pointerId)
    return
  }

  const target = event.target as Element | null
  const holder = target?.closest('[data-element-id]') as HTMLElement | null
  const id = holder?.dataset.elementId
  if (id) {
    if (!selectedIds.value.includes(id)) {
      if (event.shiftKey) store.selectMany([id], true)
      else store.select(id)
    }
    const initial = selectedElements.value.map(clone)
    if (!initial.length) return
    drag.value = { kind: 'move', start: point, initial, moved: false }
    stage.value?.setPointerCapture(event.pointerId)
    return
  }

  // Once selected, anywhere inside the object drags it, even without a fill.
  // While editing points the interior is left free for point marquees.
  if (
    !vectorEditing.value &&
    selected.value &&
    bounds.value &&
    insideBox(raw, bounds.value)
  ) {
    drag.value = {
      kind: 'move',
      start: point,
      initial: selectedElements.value.map(clone),
      moved: false,
    }
    stage.value?.setPointerCapture(event.pointerId)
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
  stage.value?.setPointerCapture(event.pointerId)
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
    finishDrag(event)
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
    if (distance > 4 / Math.max(scale.value, 0.01)) {
      store.setPenHandle(current.index, raw)
    }
    penCursor.value = null
    return
  }

  if (current.kind === 'resize') {
    store.applyResizeSelection(
      current.initial,
      current.bounds,
      // Snap the edges being pulled to the same 0.5 grid the draw/move paths use.
      resizeBounds(
        current,
        snapPoint(raw),
        event.shiftKey || sizeLinked.value,
        event.altKey,
      ),
    )
    return
  }

  if (current.kind === 'points-resize') {
    store.applyPointsResize(
      current.initial,
      current.indices,
      current.bounds,
      // Points can sit much closer than 1 unit; keep the same handle logic but
      // allow the hull to stay small.
      resizeBounds(
        current,
        snapPoint(raw),
        event.shiftKey || sizeLinked.value,
        event.altKey,
        0.01,
      ),
    )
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
    if (!current.moved) {
      store.snapshot()
      current.moved = true
    }
  }

  if (current.kind === 'move') {
    if (delta.x === 0 && delta.y === 0) return
    if (!current.moved) {
      store.snapshot()
      current.moved = true
    }
    current.initial.forEach((entry) => {
      store.updateElement(entry.id, shiftElement(entry, delta.x, delta.y))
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
  if (travelled * scale.value < 3) {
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

  const ids = elements.value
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

/**
 * Ends whatever drag is running. Also used as a safety net for releases the
 * stage never hears (fast click, lost pointer capture, window left), so a
 * resize can never keep following the cursor after the button is up.
 */
const finishDrag = (event: PointerEvent | null): void => {
  stage.value?.classList.remove('is-point-dragging')
  hoverCursor.value = null
  const current = drag.value
  if (!current) return
  if (current.kind === 'draw') finishDraw()
  if (current.kind === 'marquee') finishMarquee(current)
  drag.value = null
  if (tool.value === 'pen') penCursor.value = null
  if (
    event &&
    stage.value?.hasPointerCapture(event.pointerId)
  ) {
    stage.value.releasePointerCapture(event.pointerId)
  }
}

const onPointerUp = (event: PointerEvent): void => {
  finishDrag(event)
}

const onWindowPointerEnd = (event: PointerEvent): void => {
  if (drag.value) finishDrag(event)
}

const onWindowBlur = (): void => {
  if (drag.value) finishDrag(null)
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
  const tolerance = 8 / Math.max(scale.value, 0.01)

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

const TOOL_KEYS: Record<string, 'select' | 'pen' | 'line' | 'rect' | 'circle'> = {
  v: 'select',
  p: 'pen',
  l: 'line',
  r: 'rect',
  c: 'circle',
}

const onKeyDown = (event: KeyboardEvent): void => {
  if (isTyping(event.target)) return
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

  if (event.key === 'Escape') {
    // Escape is owned by the canvas while the editor is open. Always consume it
    // so the editor shell cannot navigate back to the library once the last
    // level of selection has been cleared.
    event.preventDefault()
    event.stopImmediatePropagation()
    if (tool.value === 'pen') {
      store.penFinish()
      store.setTool('select')
      return
    }
    // Step out one level at a time: point → point-edit mode → object → canvas.
    if (vectorEditId.value) {
      if (selectedAnchorIds.value.length || selectedAnchorId.value) {
        store.selectAnchor(null)
      } else {
        store.exitVectorEdit()
      }
      return
    }
    if (selectedIds.value.length) store.select(null)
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
    if (anchor?.commandIndex !== undefined && selected.value?.kind === 'path') {
      store.deleteAnchor(anchor.commandIndex)
    } else if (!vectorEditId.value) {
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
    // In point editing the arrows nudge the selected points, not the object.
    if (vectorEditId.value && !selectedAnchorIds.value.length) return
    store.nudge(move[0], move[1])
  }
}

const measure = (): void => {
  const rect = svg.value?.getBoundingClientRect()
  if (rect?.width) canvasScale.value = rect.width / CANVAS
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pointerup', onWindowPointerEnd)
  window.addEventListener('pointercancel', onWindowPointerEnd)
  window.addEventListener('blur', onWindowBlur)
  measure()
  resizeObserver = new ResizeObserver(measure)
  if (svg.value) resizeObserver.observe(svg.value)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('pointerup', onWindowPointerEnd)
  window.removeEventListener('pointercancel', onWindowPointerEnd)
  window.removeEventListener('blur', onWindowBlur)
  resizeObserver?.disconnect()
})

const elementClass = (id: string): string => {
  return [
    'element',
    selected.value?.id === id ? 'is-selected' : '',
    hoverId.value === id ? 'is-hover' : '',
  ]
    .filter(Boolean)
    .join(' ')
}
</script>

<template>
  <div
    ref="stage"
    class="edit-canvas"
    :class="[
      `tool-${tool}`,
      { 'is-object-mode': showObjectHandles, 'is-filled': paint === 'fill' },
    ]"
    :style="{
      cursor: hoverCursor ?? undefined,
      '--point-cursor': POINT_CURSOR,
      '--draft-color': color,
    }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @pointerleave="onPointerLeave"
    @dblclick="onDoubleClick"
    @contextmenu.prevent
  >
    <svg
      ref="svg"
      class="edit-svg"
      viewBox="0 0 24 24"
      aria-label="Edit canvas, 24 by 24 units"
    >
      <rect class="canvas-bg" x="0" y="0" width="24" height="24" />
      <path
        v-if="showGrid"
        class="grid"
        :d="gridPath"
        :style="{ strokeWidth: screen(0.8) }"
      />

      <text
        v-if="!elements.length"
        class="empty-hint"
        x="12"
        y="12"
        :style="{ fontSize: screen(13) }"
      >
        Draw on the grid
      </text>

      <g
        v-for="element in elements"
        :key="element.id"
        :data-element-id="element.id"
        :class="elementClass(element.id)"
        :style="{
          '--stroke': color,
          '--fill': paint === 'fill' ? color : 'none',
          '--stroke-width': paint === 'fill' ? 0 : strokeWidth,
        }"
      >
        <EditElement :element="element" />
      </g>

      <!-- Outlines live above every object, like the selection frame, so an
           upper layer can never hide the selected path. -->
      <g
        v-for="element in selectedElements"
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
    </svg>

    <div
      v-if="showResizeBox && bounds"
      class="size-chip"
      :style="sizeChipStyle"
    >
      {{ sizeChipText }}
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
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
  touch-action: none;
  user-select: none;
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
  stroke: rgba(27, 26, 22, 0.1);
  stroke-width: 0.06;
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
  stroke-linecap: round;
  stroke-linejoin: round;
  /* Unfilled objects are only clickable on their stroke, so stacked shapes
     that have no fill let clicks fall through to the layer below. */
  pointer-events: stroke;
  /* Cursor comes from the canvas so edge-resize cursors win over the object. */
  cursor: inherit;
}

.is-filled .element {
  pointer-events: visiblePainted;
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
