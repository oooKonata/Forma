<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import ElementShape from './ElementShape.vue'
import { useEditorStore } from '@/stores/editor'
import type {
  EditorAnchor,
  EditorElement,
  LineElement,
  RectElement,
  CircleElement,
} from '@/types/editor'
import { movePathAnchor, pathCoordinates, setPathHandle } from '@/utils/svg-path'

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

type Drag = AnchorDrag | DrawDrag

const store = useEditorStore()
const {
  elements,
  selected,
  anchors,
  tool,
  penPoints,
  penCursor,
  strokeWidth,
  color,
  snap,
  snapStep,
  showGrid,
  showKeylines,
  selectedAnchorId,
} = storeToRefs(store)

const stage = ref<HTMLDivElement | null>(null)
const svg = ref<SVGSVGElement | null>(null)
const drag = ref<Drag | null>(null)
const hoverId = ref<string | null>(null)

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

const scale = computed(() => {
  const rect = svg.value?.getBoundingClientRect()
  return rect && rect.width ? rect.width / CANVAS : 1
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
      rx: 2,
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

const penPreview = computed(() => {
  const points = penPoints.value
  if (!points.length) return ''
  const out = [`M${points[0]?.x ?? 0} ${points[0]?.y ?? 0}`]
  for (let i = 1; i < points.length; i += 1) {
    out.push(`L${points[i]?.x ?? 0} ${points[i]?.y ?? 0}`)
  }
  if (penCursor.value) out.push(`L${penCursor.value.x} ${penCursor.value.y}`)
  return out.join(' ')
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

const handleLines = computed(() => {
  const element = selected.value
  if (!element || element.kind !== 'path') return []
  const lines: { id: string; x1: number; y1: number; x2: number; y2: number }[] =
    []
  anchors.value.forEach((anchor) => {
    if (anchor.kind !== 'c1' && anchor.kind !== 'c2') return
    const index = anchor.commandIndex ?? 0
    const buddyId = anchor.kind === 'c1' ? `p${index - 1}end` : `p${index}end`
    const buddy = anchors.value.find((entry) => entry.id === buddyId)
    if (!buddy) return
    lines.push({ id: anchor.id, x1: buddy.x, y1: buddy.y, x2: anchor.x, y2: anchor.y })
  })
  return lines
})

const hitAnchor = (point: Point): EditorAnchor | null => {
  const tolerance = 9 / Math.max(scale.value, 0.01)
  let best: EditorAnchor | null = null
  let bestDistance = tolerance
  anchors.value.forEach((anchor) => {
    const distance = Math.hypot(anchor.x - point.x, anchor.y - point.y)
    if (distance <= bestDistance) {
      best = anchor
      bestDistance = distance
    }
  })
  return best
}

const applyAnchorDrag = (
  initial: EditorElement,
  anchor: EditorAnchor,
  pointer: Point,
  delta: Point,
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

const onPointerDown = (event: PointerEvent): void => {
  if (event.button !== 0) return
  const raw = toUnits(event)
  const point = snapPoint(raw)

  if (tool.value === 'pen') {
    const first = penPoints.value[0]
    if (
      first &&
      penPoints.value.length > 1 &&
      Math.hypot(first.x - point.x, first.y - point.y) <= 8 / Math.max(scale.value, 0.01)
    ) {
      store.penFinish()
      return
    }
    store.penAddPoint({ x: point.x, y: point.y })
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
  if (holder?.dataset.elementId) {
    store.select(holder.dataset.elementId)
    hoverId.value = holder.dataset.elementId
    return
  }
  store.select(null)
}

const onPointerMove = (event: PointerEvent): void => {
  const raw = toUnits(event)
  const point = snapPoint(raw)
  const current = drag.value

  if (tool.value === 'pen') {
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

  const delta = { x: point.x - current.start.x, y: point.y - current.start.y }
  const next = applyAnchorDrag(current.initial, current.anchor, point, delta)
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
    return pointSegmentDistance(
      point,
      from,
      { x: next.params[0] ?? 0, y: next.params[1] ?? 0 },
    )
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
  commands: { type: string; params: number[] }[],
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

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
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
    class="editor-stage"
    :class="`tool-${tool}`"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @pointerleave="penCursor = null"
    @dblclick="onDoubleClick"
    @contextmenu.prevent
  >
    <svg ref="svg" class="stage-svg" viewBox="0 0 24 24" aria-label="Icon canvas">
      <rect class="canvas-bg" x="0" y="0" width="24" height="24" />
      <path v-if="showGrid" class="grid" :d="gridPath" />
      <g v-if="showKeylines" class="keylines">
        <rect x="2" y="2" width="20" height="20" />
        <circle cx="12" cy="12" r="11" />
      </g>

      <g
        v-for="element in elements"
        :key="element.id"
        :data-element-id="element.id"
        :class="elementClass(element.id)"
        :style="{ '--stroke': color, '--stroke-width': strokeWidth }"
      >
        <ElementShape :element="element" class="hit-area" />
        <ElementShape :element="element" />
      </g>

      <g v-if="draft" class="draft">
        <ElementShape :element="draft" />
      </g>

      <g v-if="tool === 'pen' && penPoints.length" class="pen-draft">
        <path :d="penPreview" />
        <circle
          v-for="(entry, index) in penPoints"
          :key="index"
          class="pen-point"
          :cx="entry.x"
          :cy="entry.y"
          r="0.7"
        />
      </g>

      <g v-if="bounds" class="selection-box">
        <rect
          :x="bounds.x - 0.5"
          :y="bounds.y - 0.5"
          :width="bounds.width + 1"
          :height="bounds.height + 1"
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
        />
        <template v-for="anchor in anchors" :key="anchor.id">
          <circle
            v-if="anchor.kind === 'c1' || anchor.kind === 'c2'"
            class="anchor handle"
            :class="{ 'is-picked': anchor.id === selectedAnchorId }"
            :cx="anchor.x"
            :cy="anchor.y"
            r="0.55"
          />
          <circle
            v-else-if="anchor.kind === 'center'"
            class="anchor center"
            :class="{ 'is-picked': anchor.id === selectedAnchorId }"
            :cx="anchor.x"
            :cy="anchor.y"
            r="0.85"
          />
          <rect
            v-else
            class="anchor"
            :class="{ 'is-picked': anchor.id === selectedAnchorId }"
            :x="anchor.x - 0.7"
            :y="anchor.y - 0.7"
            width="1.4"
            height="1.4"
            rx="0.3"
          />
        </template>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.editor-stage {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper);
  touch-action: none;
  user-select: none;
}

.tool-pen,
.tool-line,
.tool-rect,
.tool-circle {
  cursor: crosshair;
}

.stage-svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.canvas-bg {
  fill: var(--paper);
}

.grid {
  fill: none;
  stroke: rgba(27, 26, 22, 0.07);
  stroke-width: 0.06;
}

.keylines {
  fill: none;
  stroke: rgba(27, 26, 22, 0.16);
  stroke-width: 0.06;
  stroke-dasharray: 0.6 0.6;
}

.element {
  fill: none;
  stroke: var(--stroke, var(--ink));
  stroke-width: var(--stroke-width, 2);
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
  cursor: pointer;
}

/* Wide invisible target so thin lines are still easy to grab. */
.hit-area {
  fill: none;
  stroke: transparent;
  stroke-width: 5;
  pointer-events: stroke;
  cursor: pointer;
}

.element.is-hover .hit-area {
  stroke: transparent;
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

.pen-draft {
  stroke-dasharray: 0.8 0.8;
}

.pen-point {
  fill: var(--accent);
  stroke: none;
}

.selection-box rect {
  fill: none;
  stroke: var(--accent);
  stroke-width: 0.07;
  stroke-dasharray: 0.7 0.7;
  opacity: 0.7;
  pointer-events: none;
}

.anchors {
  pointer-events: none;
}

.anchor {
  fill: var(--paper);
  stroke: var(--accent);
  stroke-width: 0.16;
}

.anchor.handle {
  fill: var(--paper);
  stroke-width: 0.14;
}

.anchor.center {
  fill: transparent;
}

.anchor.is-picked {
  fill: var(--accent);
}

.handle-line {
  stroke: var(--accent);
  stroke-width: 0.06;
  stroke-dasharray: 0.5 0.5;
  opacity: 0.6;
}
</style>





