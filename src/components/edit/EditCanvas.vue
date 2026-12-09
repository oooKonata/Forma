<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import StudioElement from './StudioElement.vue'
import { useStudioStore } from '@/stores/studio'
import type {
  CircleElement,
  EditorAnchor,
  EditorElement,
  LineElement,
  PathCommand,
  RectElement,
} from '@/types/editor'
import {
  commandsToD,
  movePathAnchor,
  pathCoordinates,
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
}

interface DrawDrag {
  kind: 'draw'
  start: Point
  current: Point
}

interface MoveDrag {
  kind: 'move'
  start: Point
  initial: EditorElement
  moved: boolean
}

interface PenDrag {
  kind: 'pen'
  index: number
  start: Point
}

type Drag = AnchorDrag | DrawDrag | MoveDrag | PenDrag

const store = useStudioStore()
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
  selectedAnchorId,
} = storeToRefs(store)

const stage = ref<HTMLDivElement | null>(null)
const svg = ref<SVGSVGElement | null>(null)
const drag = ref<Drag | null>(null)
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
      rx: Math.min(store.defaultRadius, width / 2, height / 2),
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

const bounds = computed(() => {
  const element = selected.value
  if (!element) return null
  if (element.kind === 'path') {
    const points = pathCoordinates(element.commands)
    if (!points.length) return null
    const xs = points.map((entry) => entry.x)
    const ys = points.map((entry) => entry.y)
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    }
  }
  if (element.kind === 'circle') {
    return {
      x: element.cx - element.r,
      y: element.cy - element.r,
      width: element.r * 2,
      height: element.r * 2,
    }
  }
  if (element.kind === 'rect') {
    return {
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
    }
  }
  return {
    x: Math.min(element.x1, element.x2),
    y: Math.min(element.y1, element.y2),
    width: Math.abs(element.x2 - element.x1),
    height: Math.abs(element.y2 - element.y1),
  }
})

const visibleAnchors = computed<EditorAnchor[]>(() => {
  if (selected.value?.kind !== 'path') return anchors.value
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
  rect.rx = Math.min(rect.rx ?? 0, rect.width / 2, rect.height / 2)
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
      const startRadius = initial.kind === 'rect' ? (initial.rx ?? 0) : 0
      const raw =
        startRadius +
        ((pointer.x - anchor.x) * direction.x +
          (pointer.y - anchor.y) * direction.y) /
          2
      const limit = Math.min(12, next.width / 2, next.height / 2)
      next.rx = clamp(Math.round(raw * 2) / 2, 0, limit)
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
      return
    }
    store.penAddPoint({ x: point.x, y: point.y })
    drag.value = { kind: 'pen', index: penPoints.value.length - 1, start: point }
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
  if (anchor && element) {
    store.selectAnchor(anchor.id)
    store.snapshot()
    drag.value = {
      kind: 'anchor',
      anchor,
      start: point,
      initial: clone(element),
    }
    stage.value?.setPointerCapture(event.pointerId)
    return
  }

  const target = event.target as Element | null
  const holder = target?.closest('[data-element-id]') as HTMLElement | null
  const id = holder?.dataset.elementId
  if (id) {
    if (selected.value?.id !== id) store.select(id)
    const initial = elements.value.find((entry) => entry.id === id)
    if (!initial) return
    drag.value = { kind: 'move', start: point, initial: clone(initial), moved: false }
    stage.value?.setPointerCapture(event.pointerId)
    return
  }
  store.select(null)
}

const onPointerMove = (event: PointerEvent): void => {
  const raw = toUnits(event)
  const point = snapPoint(raw)
  const current = drag.value

  if (tool.value === 'pen' && (!current || current.kind !== 'pen')) {
    penCursor.value = point
  }

  if (!current) {
    if (tool.value === 'select' && event.pointerType === 'mouse') {
      const holder = (event.target as Element | null)?.closest(
        '[data-element-id]',
      ) as HTMLElement | null
      hoverId.value = holder?.dataset.elementId ?? null
    }
    return
  }

  if (current.kind === 'draw') {
    current.current = point
    return
  }

  if (current.kind === 'pen') {
    const distance = Math.hypot(raw.x - current.start.x, raw.y - current.start.y)
    if (distance > 2 / Math.max(scale.value, 0.01)) {
      store.setPenHandle(current.index, raw)
    }
    penCursor.value = null
    return
  }

  const delta = { x: point.x - current.start.x, y: point.y - current.start.y }

  if (current.kind === 'move') {
    if (delta.x === 0 && delta.y === 0) return
    if (!current.moved) {
      store.snapshot()
      current.moved = true
    }
    store.updateElement(
      current.initial.id,
      shiftElement(current.initial, delta.x, delta.y),
    )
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

const onPointerUp = (event: PointerEvent): void => {
  if (!drag.value) return
  if (drag.value.kind === 'draw') finishDraw()
  drag.value = null
  if (tool.value === 'pen') penCursor.value = null
  if (stage.value?.hasPointerCapture(event.pointerId)) {
    stage.value.releasePointerCapture(event.pointerId)
  }
}

const onDoubleClick = (event: MouseEvent): void => {
  const element = selected.value
  if (!element || element.kind !== 'path' || tool.value !== 'select') return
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
  if (bestIndex >= 0) store.insertPoint(bestIndex)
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
    store.penCancel()
    store.setTool('select')
    return
  }
  if (event.key === 'Enter' && tool.value === 'pen') {
    store.penFinish()
    return
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    const anchorId = selectedAnchorId.value
    const anchor = anchors.value.find((entry) => entry.id === anchorId)
    if (anchor?.commandIndex !== undefined && selected.value?.kind === 'path') {
      store.deleteAnchor(anchor.commandIndex)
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
  const step = event.shiftKey ? 1 : 0.5
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  }
  const move = moves[event.key]
  if (move) {
    event.preventDefault()
    store.nudge(move[0], move[1])
  }
}

const measure = (): void => {
  const rect = svg.value?.getBoundingClientRect()
  if (rect?.width) canvasScale.value = rect.width / CANVAS
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  measure()
  resizeObserver = new ResizeObserver(measure)
  if (svg.value) resizeObserver.observe(svg.value)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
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
    class="studio-canvas"
    :class="`tool-${tool}`"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @pointerleave="penCursor = null"
    @dblclick="onDoubleClick"
    @contextmenu.prevent
  >
    <svg
      ref="svg"
      class="studio-svg"
      viewBox="0 0 24 24"
      aria-label="Studio canvas, 24 by 24 units"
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
        <StudioElement
          :element="element"
          class="hit-area"
          :stroke-width="screen(10)"
        />
        <StudioElement :element="element" />
      </g>

      <g v-if="draft" class="draft">
        <StudioElement :element="draft" />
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

      <g v-if="bounds && selected?.kind !== 'path'" class="selection-box">
        <rect
          :x="bounds.x - screen(4)"
          :y="bounds.y - screen(4)"
          :width="bounds.width + screen(8)"
          :height="bounds.height + screen(8)"
          :style="{
            strokeWidth: screen(1),
            strokeDasharray: `${screen(4)} ${screen(4)}`,
          }"
        />
      </g>

      <g v-if="selected" class="anchors">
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
            :class="{ 'is-picked': anchor.id === selectedAnchorId }"
            :cx="anchor.x"
            :cy="anchor.y"
            :r="screen(5.5)"
            :style="{ strokeWidth: screen(1.5) }"
          />
        </template>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.studio-canvas {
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

.studio-svg {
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
  pointer-events: none;
  cursor: pointer;
}

.hit-area {
  fill: transparent;
  stroke: transparent;
  pointer-events: all;
  cursor: pointer;
}

.element.is-hover {
  stroke: var(--accent);
}

.draft,
.pen-draft {
  fill: none;
  stroke: var(--accent);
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

.selection-box rect {
  fill: none;
  stroke: var(--accent);
  opacity: 0.7;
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
