import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  EditorAnchor,
  EditorElement,
  EditorIssue,
  EditorTool,
  PathCommand,
  PathElement,
} from '@/types/editor'
import {
  commandsToD,
  movePathAnchor,
  parsePath,
  pathAnchors,
  pathCoordinates,
  penPointsToCommands,
  removeCommand,
  setPathHandle,
  splitSegment,
} from '@/utils/svg-path'
import type { PenPoint } from '@/utils/svg-path'
import {
  createElementId,
  elementsToSvg,
  parseSvgDocument,
} from '@/utils/svg-document'

const CANVAS = 24
/** lucide keeps one unit of padding on every side of the 24px canvas. */
const LIVE_MIN = 1
const LIVE_MAX = 23
const HISTORY_LIMIT = 60

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Decimal places of a coordinate, capped by the string form. */
const decimalsOf = (value: number): number => {
  const text = String(Math.round(value * 1000) / 1000)
  const dot = text.indexOf('.')
  return dot === -1 ? 0 : text.length - dot - 1
}

const sampleCommands = (): PathCommand[] =>
  parsePath('M21 21L16.66 16.66')

const sampleElements = (): EditorElement[] => [
  { id: createElementId(), kind: 'circle', cx: 11, cy: 11, r: 8 },
  {
    id: createElementId(),
    kind: 'path',
    commands: sampleCommands(),
  },
]

export const useEditorStore = defineStore('editor', () => {
  const elements = ref<EditorElement[]>(sampleElements())
  const selectedId = ref<string | null>(elements.value[0]?.id ?? null)
  const selectedAnchorId = ref<string | null>(null)
  const tool = ref<EditorTool>('select')

  const strokeWidth = ref(2)
  const color = ref('#1b1a16')

  const showGrid = ref(true)
  const showKeylines = ref(true)
  const snap = ref(true)
  const snapStep = ref(0.5)

  const penPoints = ref<PenPoint[]>([])
  const penCursor = ref<{ x: number; y: number } | null>(null)
  const status = ref<string | null>(null)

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
    elements.value.push(copy)
    selectedId.value = copy.id
  }

  const removeSelected = (): void => {
    if (!selected.value) return
    snapshot()
    elements.value = elements.value.filter(
      (element) => element.id !== selectedId.value,
    )
    selectedId.value = elements.value[elements.value.length - 1]?.id ?? null
    selectedAnchorId.value = null
  }

  const clearAll = (): void => {
    if (!elements.value.length) return
    snapshot()
    elements.value = []
    selectedId.value = null
    selectedAnchorId.value = null
  }

  /** Keyboard nudge for the selected anchor (or the whole element). */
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
        // No anchor picked: move the whole path.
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
    const element: EditorElement = {
      id: createElementId(),
      kind: 'rect',
      x,
      y,
      width,
      height,
      rx: 2,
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

  const penFinish = (): void => {
    const points = penPoints.value
    penPoints.value = []
    if (points.length < 2) return
    const element: PathElement = {
      id: createElementId(),
      kind: 'path',
      commands: penPointsToCommands(points),
    }
    elements.value.push(element)
    selectedId.value = element.id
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

  const replaceDocument = (text: string): boolean => {
    const parsed = parseSvgDocument(text)
    if (parsed.error || !parsed.elements.length) {
      status.value = parsed.error ?? 'Nothing to import.'
      return false
    }
    snapshot()
    elements.value = parsed.elements
    selectedId.value = parsed.elements[0]?.id ?? null
    selectedAnchorId.value = null
    status.value = `Imported ${parsed.elements.length} element${parsed.elements.length === 1 ? '' : 's'}.`
    return true
  }

  const svgCode = computed(() =>
    elementsToSvg(elements.value, strokeWidth.value, color.value),
  )

  /** Anchors for the selected element, drawn as draggable dots. */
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
      return corners.map((corner, index) => ({
        id: `corner${index}`,
        kind: 'corner' as const,
        corner: index,
        x: corner.x,
        y: corner.y,
      }))
    }

    return [
      { id: 'a', kind: 'end', x: element.x1, y: element.y1 },
      { id: 'b', kind: 'end', x: element.x2, y: element.y2 },
    ]
  })

  /** Design-principle checks shown in the right column. */
  const issues = computed<EditorIssue[]>(() => {
    const list: EditorIssue[] = []
    const coordinates: number[] = []

    elements.value.forEach((element) => {
      if (element.kind === 'path') {
        pathCoordinates(element.commands).forEach((entry) => {
          coordinates.push(entry.x, entry.y)
        })
      } else if (element.kind === 'circle') {
        coordinates.push(
          element.cx - element.r,
          element.cy - element.r,
          element.cx + element.r,
          element.cy + element.r,
        )
      } else if (element.kind === 'rect') {
        coordinates.push(
          element.x,
          element.y,
          element.x + element.width,
          element.y + element.height,
        )
      } else {
        coordinates.push(element.x1, element.y1, element.x2, element.y2)
      }
    })

    if (!elements.value.length) {
      list.push({
        level: 'warn',
        label: 'Empty canvas',
        detail: 'Draw something before exporting.',
      })
    } else {
      list.push({
        level: 'ok',
        label: `${elements.value.length} element${elements.value.length === 1 ? '' : 's'}`,
        detail: 'Inside the 24 × 24 canvas.',
      })
    }

    const outside = coordinates.filter(
      (value) => value < LIVE_MIN - 0.001 || value > LIVE_MAX + 0.001,
    )
    if (outside.length) {
      list.push({
        level: 'warn',
        label: 'Crosses the padding',
        detail: `lucide keeps 1px of clear space: ${outside.length} point${outside.length === 1 ? '' : 's'} outside 1–23.`,
      })
    } else if (elements.value.length) {
      list.push({
        level: 'ok',
        label: '1px padding respected',
        detail: 'Everything sits inside 1–23.',
      })
    }

    const messy = coordinates.filter((value) => decimalsOf(value) > 2)
    if (messy.length) {
      list.push({
        level: 'warn',
        label: 'Long decimals',
        detail: `${messy.length} coordinate${messy.length === 1 ? '' : 's'} carry more than two decimals.`,
      })
    } else if (elements.value.length) {
      list.push({
        level: 'ok',
        label: 'Clean coordinates',
        detail: 'Two decimals at most, the way lucide writes its sources.',
      })
    }

    list.push({
      level: strokeWidth.value === 2 ? 'ok' : 'warn',
      label: `Stroke ${strokeWidth.value}px`,
      detail:
        strokeWidth.value === 2
          ? 'The lucide default.'
          : 'lucide icons are drawn at 2px so they read at 24px.',
    })

    list.push({
      level: 'ok',
      label: 'Round caps and joins',
      detail: 'Applied on export and on the canvas.',
    })

    return list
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
    showGrid,
    showKeylines,
    snap,
    snapStep,
    penPoints,
    penCursor,
    status,
    selected,
    anchors,
    issues,
    svgCode,
    codeD,
    canUndo,
    canRedo,
    snapshot,
    undo,
    redo,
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
    penFinish,
    penCancel,
    insertPoint,
    deleteAnchor,
    replaceDocument,
  }
})

function shiftCommand(command: PathCommand, dx: number, dy: number): void {
  if (command.type === 'Z') return
  if (command.type === 'A') {
    // rx, ry, rotation and the arc flags are not coordinates.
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



