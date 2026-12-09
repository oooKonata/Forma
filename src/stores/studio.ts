import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  EditorAnchor,
  EditorElement,
  EditorTool,
  PathCommand,
  PathElement,
} from '@/types/editor'
import {
  commandsToD,
  movePathAnchor,
  pathAnchors,
  penPointsToCommands,
  removeCommand,
  setPathHandle,
  splitSegment,
} from '@/utils/svg-path'
import type { PenPoint } from '@/utils/svg-path'
import { createElementId, elementsToSvg } from '@/utils/svg-document'
import type { IconPaint } from '@/types/icon'

const CANVAS = 24
const HISTORY_LIMIT = 60
const MAX_RADIUS = 12

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Rounds to half units so the radius slider stays predictable. */
const roundHalf = (value: number): number => Math.round(value * 2) / 2

export const useStudioStore = defineStore('studio', () => {
  const elements = ref<EditorElement[]>([])
  const selectedId = ref<string | null>(null)
  const selectedAnchorId = ref<string | null>(null)
  const tool = ref<EditorTool>('select')

  const strokeWidth = ref(2)
  const color = ref('#1b1a16')
  const paint = ref<IconPaint>('stroke')
  const defaultRadius = ref(3)

  const showGrid = ref(true)
  const snap = ref(true)
  const snapStep = ref(0.5)

  const penPoints = ref<PenPoint[]>([])
  const penCursor = ref<{ x: number; y: number } | null>(null)

  const past = ref<string[]>([])
  const future = ref<string[]>([])

  const selected = computed<EditorElement | null>(
    () => elements.value.find((element) => element.id === selectedId.value) ?? null,
  )

  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)

  const snapshot = (): void => {
    past.value.push(JSON.stringify(elements.value))
    if (past.value.length > HISTORY_LIMIT) past.value.shift()
    future.value = []
  }

  const restore = (raw: string): void => {
    elements.value = JSON.parse(raw) as EditorElement[]
    if (!elements.value.some((element) => element.id === selectedId.value)) {
      selectedId.value = elements.value[0]?.id ?? null
    }
    selectedAnchorId.value = null
  }

  const undo = (): void => {
    const previous = past.value.pop()
    if (!previous) return
    future.value.push(JSON.stringify(elements.value))
    restore(previous)
  }

  const redo = (): void => {
    const next = future.value.pop()
    if (!next) return
    past.value.push(JSON.stringify(elements.value))
    restore(next)
  }

  /** Replace the working document, e.g. when a page loads an existing icon. */
  const load = (
    next: EditorElement[],
    nextPaint: IconPaint = 'stroke',
  ): void => {
    elements.value = clone(next)
    paint.value = nextPaint
    selectedId.value = elements.value[0]?.id ?? null
    selectedAnchorId.value = null
    tool.value = 'select'
    penPoints.value = []
    penCursor.value = null
    past.value = []
    future.value = []
  }

  /** Blank document: Studio always opens empty. */
  const reset = (): void => {
    load([])
  }

  const select = (id: string | null): void => {
    selectedId.value = id
    selectedAnchorId.value = null
    if (id) tool.value = 'select'
  }

  const selectAnchor = (id: string | null): void => {
    selectedAnchorId.value = id
  }

  const setTool = (next: EditorTool): void => {
    if (next !== 'pen') penPoints.value = []
    tool.value = next
  }

  const updateElement = (id: string, next: EditorElement): void => {
    const index = elements.value.findIndex((element) => element.id === id)
    if (index >= 0) elements.value[index] = next
  }

  const duplicateSelected = (): void => {
    const element = selected.value
    if (!element) return
    snapshot()
    const copy = clone(element)
    copy.id = createElementId()
    if (copy.kind === 'path') {
      copy.commands = copy.commands.map((command) => ({
        type: command.type,
        params: [...command.params],
      }))
    }
    if (copy.kind === 'rect') {
      copy.x += 1
      copy.y += 1
    } else if (copy.kind === 'circle') {
      copy.cx += 1
      copy.cy += 1
    } else if (copy.kind === 'line') {
      copy.x1 += 1
      copy.y1 += 1
      copy.x2 += 1
      copy.y2 += 1
    } else {
      copy.commands.forEach((command) => shiftCommand(command, 1, 1))
    }
    elements.value.push(copy)
    selectedId.value = copy.id
  }

  const removeSelected = (): void => {
    if (!selected.value) return
    snapshot()
    elements.value = elements.value.filter(
      (element) => element.id !== selectedId.value,
    )
    selectedId.value = null
    selectedAnchorId.value = null
  }

  const clearAll = (): void => {
    if (!elements.value.length) return
    snapshot()
    elements.value = []
    selectedId.value = null
    selectedAnchorId.value = null
    penPoints.value = []
  }

  const nudge = (dx: number, dy: number): void => {
    const element = selected.value
    if (!element) return
    snapshot()
    const anchorId = selectedAnchorId.value

    if (element.kind === 'path') {
      const next = clone(element)
      const anchor = pathAnchors(element.commands).find(
        (entry) => entry.id === anchorId,
      )
      if (anchor && anchor.commandIndex !== undefined) {
        if (anchor.kind === 'c1' || anchor.kind === 'c2') {
          setPathHandle(
            next.commands,
            anchor.commandIndex,
            anchor.kind,
            anchor.x + dx,
            anchor.y + dy,
          )
        } else {
          movePathAnchor(next.commands, anchor.commandIndex, dx, dy)
        }
      } else {
        next.commands.forEach((command) => shiftCommand(command, dx, dy))
      }
      updateElement(element.id, next)
      return
    }

    const next = clone(element)
    if (next.kind === 'circle') {
      next.cx += dx
      next.cy += dy
    } else if (next.kind === 'rect') {
      next.x += dx
      next.y += dy
    } else if (next.kind === 'line') {
      next.x1 += dx
      next.x2 += dx
      next.y1 += dy
      next.y2 += dy
    }
    updateElement(element.id, next)
  }

  const addCircle = (cx: number, cy: number, r: number): void => {
    snapshot()
    const element: EditorElement = {
      id: createElementId(),
      kind: 'circle',
      cx,
      cy,
      r,
    }
    elements.value.push(element)
    selectedId.value = element.id
    tool.value = 'select'
  }

  const addRect = (
    x: number,
    y: number,
    width: number,
    height: number,
  ): void => {
    snapshot()
    const rx = Math.min(defaultRadius.value, width / 2, height / 2)
    const element: EditorElement = {
      id: createElementId(),
      kind: 'rect',
      x,
      y,
      width,
      height,
      rx,
    }
    elements.value.push(element)
    selectedId.value = element.id
    tool.value = 'select'
  }

  const addLine = (x1: number, y1: number, x2: number, y2: number): void => {
    snapshot()
    const element: EditorElement = {
      id: createElementId(),
      kind: 'line',
      x1,
      y1,
      x2,
      y2,
    }
    elements.value.push(element)
    selectedId.value = element.id
    tool.value = 'select'
  }

  const penAddPoint = (entry: PenPoint): void => {
    if (!penPoints.value.length) snapshot()
    penPoints.value = [...penPoints.value, entry]
  }

  /** Drag on a pen click sets the outgoing handle and mirrors the incoming one. */
  const setPenHandle = (
    index: number,
    out: { x: number; y: number } | null,
  ): void => {
    const entry = penPoints.value[index]
    if (!entry) return
    const next = penPoints.value.slice()
    next[index] = {
      ...entry,
      out: out ? { x: out.x, y: out.y } : null,
      in: out ? { x: entry.x * 2 - out.x, y: entry.y * 2 - out.y } : null,
    }
    penPoints.value = next
  }

  const penFinish = (close = false): void => {
    const points = penPoints.value
    penPoints.value = []
    penCursor.value = null
    if (points.length < 2) return
    const commands = penPointsToCommands(points)
    if (close) {
      const first = points[0]
      const last = points[points.length - 1]
      if (first && last) {
        if (last.out || first.in) {
          commands.push({
            type: 'C',
            params: [
              last.out?.x ?? last.x,
              last.out?.y ?? last.y,
              first.in?.x ?? first.x,
              first.in?.y ?? first.y,
              first.x,
              first.y,
            ],
          })
        } else {
          commands.push({ type: 'L', params: [first.x, first.y] })
        }
      }
      commands.push({ type: 'Z', params: [] })
    }
    const element: PathElement = {
      id: createElementId(),
      kind: 'path',
      commands,
    }
    elements.value.push(element)
    selectedId.value = element.id
    selectedAnchorId.value = close ? 'p0end' : `p${commands.length - 1}end`
    tool.value = 'select'
  }

  const penCancel = (): void => {
    penPoints.value = []
    penCursor.value = null
  }

  const insertPoint = (commandIndex: number): void => {
    const element = selected.value
    if (!element || element.kind !== 'path') return
    const next = clone(element)
    snapshot()
    if (splitSegment(next.commands, commandIndex)) {
      updateElement(element.id, next)
      selectedAnchorId.value = null
    } else {
      past.value.pop()
    }
  }

  const deleteAnchor = (commandIndex: number): void => {
    const element = selected.value
    if (!element || element.kind !== 'path') return
    const next = clone(element)
    snapshot()
    if (removeCommand(next.commands, commandIndex)) {
      updateElement(element.id, next)
      selectedAnchorId.value = null
    } else {
      past.value.pop()
    }
  }

  /** Radius is editable for rectangles; otherwise it sets the next rect's radius. */
  const radiusEditable = computed(
    () => selected.value === null || selected.value.kind === 'rect',
  )

  const radiusLimit = computed(() => {
    const element = selected.value
    if (!element || element.kind !== 'rect') return MAX_RADIUS
    return Math.min(MAX_RADIUS, element.width / 2, element.height / 2)
  })

  const cornerRadius = computed(() => {
    const element = selected.value
    return element?.kind === 'rect'
      ? (element.rx ?? 0)
      : defaultRadius.value
  })

  const setCornerRadius = (raw: number): void => {
    const radius = roundHalf(
      Math.min(radiusLimit.value, Math.max(0, Number.isFinite(raw) ? raw : 0)),
    )
    const element = selected.value
    if (element?.kind === 'rect') {
      if ((element.rx ?? 0) === radius) return
      snapshot()
      const next = clone(element)
      next.rx = radius
      updateElement(element.id, next)
      return
    }
    defaultRadius.value = radius
  }

  const svgCode = computed(() =>
    elementsToSvg(elements.value, strokeWidth.value, color.value),
  )

  const anchors = computed<EditorAnchor[]>(() => {
    const element = selected.value
    if (!element) return []

    if (element.kind === 'path') return pathAnchors(element.commands)

    if (element.kind === 'circle') {
      return [
        { id: 'center', kind: 'center', x: element.cx, y: element.cy },
        {
          id: 'radius',
          kind: 'radius',
          x: element.cx + element.r,
          y: element.cy,
        },
      ]
    }

    if (element.kind === 'rect') {
      const corners = [
        { x: element.x, y: element.y },
        { x: element.x + element.width, y: element.y },
        { x: element.x + element.width, y: element.y + element.height },
        { x: element.x, y: element.y + element.height },
      ]
      const directions = [
        { x: 1, y: 1 },
        { x: -1, y: 1 },
        { x: -1, y: -1 },
        { x: 1, y: -1 },
      ]
      const inset =
        ((element.rx ?? 0) + 0.35) * Math.SQRT1_2
      return [
        ...corners.map((corner, index) => ({
          id: `corner${index}`,
          kind: 'corner' as const,
          corner: index,
          x: corner.x,
          y: corner.y,
        })),
        ...corners.map((corner, index) => {
          const direction = directions[index] ?? { x: 1, y: 1 }
          return {
            id: `radius${index}`,
            kind: 'radius' as const,
            corner: index,
            x: corner.x + direction.x * inset,
            y: corner.y + direction.y * inset,
          }
        }),
      ]
    }

    return [
      { id: 'a', kind: 'end', x: element.x1, y: element.y1 },
      { id: 'b', kind: 'end', x: element.x2, y: element.y2 },
    ]
  })

  const codeD = computed(() => {
    const element = selected.value
    if (!element) return ''
    return element.kind === 'path' ? commandsToD(element.commands) : ''
  })

  return {
    CANVAS,
    elements,
    selectedId,
    selectedAnchorId,
    tool,
    strokeWidth,
    color,
    paint,
    defaultRadius,
    showGrid,
    snap,
    snapStep,
    penPoints,
    penCursor,
    selected,
    anchors,
    radiusEditable,
    radiusLimit,
    cornerRadius,
    svgCode,
    codeD,
    canUndo,
    canRedo,
    snapshot,
    undo,
    redo,
    load,
    reset,
    select,
    selectAnchor,
    setTool,
    updateElement,
    duplicateSelected,
    removeSelected,
    clearAll,
    nudge,
    addCircle,
    addRect,
    addLine,
    penAddPoint,
    setPenHandle,
    penFinish,
    penCancel,
    insertPoint,
    deleteAnchor,
    setCornerRadius,
  }
})

function shiftCommand(command: PathCommand, dx: number, dy: number): void {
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
}
