import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  EditorAnchor,
  EditorElement,
  EditorTool,
  PathCommand,
  PathElement,
  RectRadii,
} from '@/types/editor'
import {
  commandsToD,
  movePathAnchor,
  pathAnchors,
  pathBounds,
  pathCommandEnd,
  pathCorner,
  penPointsToCommands,
  removeCommand,
  scaleCommands,
  scalePathPoints,
  setPathHandle,
  splitSegment,
  translateCommands,
} from '@/utils/svg-path'
import type { PenPoint } from '@/utils/svg-path'
import {
  RECT_RADIUS_MAX,
  clampRectRadii,
  rectRadii,
  rectToCommands,
  uniformRadii,
} from '@/utils/rect-path'
import { ellipseCommands } from '@/utils/icon-nodes'
import { createElementId, elementsToSvg } from '@/utils/svg-document'
import type { IconPaint } from '@/types/icon'

const CANVAS = 24
const HISTORY_LIMIT = 60
/** New rectangles start nearly square: a 2 unit corner, per the icon spec. */
const DEFAULT_RADIUS = 2

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Rounds to tenths: radii step by 0.1 (arrow keys, sliders). */
const roundHundredth = (value: number): number => Math.round(value * 100) / 100

export const useEditStore = defineStore('edit', () => {
  const elements = ref<EditorElement[]>([])
  const selectedId = ref<string | null>(null)
  const selectedAnchorId = ref<string | null>(null)
  /** All selected objects; `selectedId` stays the primary (last picked) one. */
  const selectedIds = ref<string[]>([])
  /** Selected point anchors while editing a path. */
  const selectedAnchorIds = ref<string[]>([])
  const tool = ref<EditorTool>('select')
  /** Element currently open in Figma-style point editing mode. */
  const vectorEditId = ref<string | null>(null)
  /** Primitive a rect/circle was converted from; restored if never touched. */
  const vectorEditOriginal = ref<EditorElement | null>(null)
  /** Any geometry update while point editing makes the conversion permanent. */
  const vectorEditDirty = ref(false)

  const strokeWidth = ref(2)
  const color = ref('#1b1a16')
  const paint = ref<IconPaint>('stroke')
  /** Corner radii the next rectangle is born with; each corner is editable. */
  const defaultRadii = ref<RectRadii>(uniformRadii(DEFAULT_RADIUS))
  /** Whether the radius panel shows the four corners separately. */
  const cornerFieldsVisible = ref(false)
  /** Inspector lock: width and height resize together on the canvas. */
  const sizeLinked = ref(false)

  const showGrid = ref(true)
  const snap = ref(true)
  const snapStep = ref(0.5)

  const penPoints = ref<PenPoint[]>([])
  const penCursor = ref<{ x: number; y: number } | null>(null)

  const past = ref<string[]>([])
  const future = ref<string[]>([])

  /** Values the icon opened with; the inspector's Reset links restore them. */
  type BaselineSnapshot = {
    color: string
    strokeWidth: number
    elements: Record<string, EditorElement>
  }
  const baseline = ref<BaselineSnapshot | null>(null)

  const captureBaseline = (): void => {
    baseline.value = {
      color: color.value,
      strokeWidth: strokeWidth.value,
      elements: Object.fromEntries(
        elements.value.map((element) => [element.id, clone(element)]),
      ),
    }
  }

  /** New shapes remember how they were born so Reset works on them too.
   *  Only the first sighting is stored: later edits must not move the goal. */
  const rememberBaseline = (element: EditorElement): void => {
    if (!baseline.value) captureBaseline()
    if (baseline.value && !baseline.value.elements[element.id]) {
      baseline.value.elements[element.id] = clone(element)
    }
  }

  const selected = computed<EditorElement | null>(
    () => elements.value.find((element) => element.id === selectedId.value) ?? null,
  )

  const selectedElements = computed<EditorElement[]>(() => {
    if (!selectedIds.value.length) return []
    return elements.value.filter((element) =>
      selectedIds.value.includes(element.id),
    )
  })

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
    vectorEditOriginal.value = null
    vectorEditDirty.value = false
    if (vectorEditId.value) {
      const editing = elements.value.find(
        (element) => element.id === vectorEditId.value,
      )
      if (!editing || editing.kind !== 'path') vectorEditId.value = null
    }
    selectedIds.value = selectedIds.value.filter((id) =>
      elements.value.some((element) => element.id === id),
    )
    if (!selectedIds.value.length && selectedId.value) {
      selectedIds.value = [selectedId.value]
    }
    if (!selectedIds.value.length) selectedId.value = null
    selectedAnchorIds.value = selectedAnchorIds.value.filter((id) =>
      anchors.value.some((anchor) => anchor.id === id),
    )
    syncCornerMode()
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
    selectedIds.value = elements.value[0]?.id ? [elements.value[0]!.id] : []
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
    vectorEditId.value = null
    vectorEditOriginal.value = null
    vectorEditDirty.value = false
    tool.value = 'select'
    penPoints.value = []
    penCursor.value = null
    past.value = []
    future.value = []
    baseline.value = null
    syncCornerMode()
  }

  /** Blank document: Edit always opens empty. */
  const reset = (): void => {
    load([])
  }

  const updateElement = (
    id: string,
    next: EditorElement,
    markDirty = true,
  ): void => {
    const index = elements.value.findIndex((element) => element.id === id)
    if (index < 0) return
    elements.value[index] = next
    // Converting a primitive into a path is not an edit; the first real
    // geometry change is. That keeps a clean exit able to restore it.
    if (markDirty && vectorEditId.value === id && vectorEditOriginal.value) {
      vectorEditDirty.value = true
    }
  }

  /**
   * Leaves point editing. A rect/circle that was converted on entry is put
   * back verbatim when no point was moved, so its parametric controls survive.
   */
  const closeVectorEdit = (restorePrimitive = true): void => {
    const id = vectorEditId.value
    const original = vectorEditOriginal.value
    if (
      id &&
      restorePrimitive &&
      original &&
      original.id === id &&
      !vectorEditDirty.value
    ) {
      const index = elements.value.findIndex((element) => element.id === id)
      if (index >= 0) elements.value[index] = clone(original)
    }
    vectorEditId.value = null
    vectorEditOriginal.value = null
    vectorEditDirty.value = false
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
    syncCornerMode()
  }

  const select = (id: string | null): void => {
    selectedId.value = id
    selectedIds.value = id ? [id] : []
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
    // Picking another object (or the empty canvas) leaves point editing.
    if (vectorEditId.value && vectorEditId.value !== id) {
      closeVectorEdit()
    }
    if (id) tool.value = 'select'
    syncCornerMode()
  }

  /** Marquee selection: `additive` keeps the previous objects (shift). */
  const selectMany = (ids: string[], additive = false): void => {
    const known = new Set(elements.value.map((element) => element.id))
    const unique = ids.filter(
      (id, index) => ids.indexOf(id) === index && known.has(id),
    )
    const next = additive
      ? [...new Set([...selectedIds.value, ...unique])]
      : unique
    if (!next.length) {
      select(null)
      return
    }
    selectedIds.value = next
    selectedId.value = next[next.length - 1] ?? null
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
    if (
      vectorEditId.value &&
      !(next.length === 1 && next[0] === vectorEditId.value)
    ) {
      closeVectorEdit()
    }
    tool.value = 'select'
    syncCornerMode()
  }

  const selectAnchor = (id: string | null): void => {
    selectedAnchorId.value = id
    selectedAnchorIds.value = id ? [id] : []
  }

  /** Point marquee: `additive` keeps the previous anchors (shift). */
  const selectAnchors = (ids: string[], additive = false): void => {
    const next = additive
      ? [...new Set([...selectedAnchorIds.value, ...ids])]
      : ids
    selectedAnchorIds.value = next
    selectedAnchorId.value = next[next.length - 1] ?? null
  }

  /**
   * Opens point editing for a path. Lines become two-point paths; rects and
   * circles are converted losslessly but remember the primitive they came
   * from, so an untouched exit restores the original shape.
   */
  const enterVectorEdit = (id?: string): void => {
    const target = elements.value.find(
      (element) => element.id === (id ?? selectedId.value),
    )
    if (!target) return

    // Leave any previous point edit first: closing it clears the primitive
    // bookmark that the conversion below is about to set.
    select(target.id)

    if (target.kind === 'line') {
      snapshot()
      vectorEditOriginal.value = null
      vectorEditDirty.value = false
      const next: PathElement = {
        id: target.id,
        kind: 'path',
        commands: [
          { type: 'M', params: [target.x1, target.y1] },
          { type: 'L', params: [target.x2, target.y2] },
        ],
      }
      updateElement(target.id, next, false)
    } else if (target.kind === 'rect' || target.kind === 'circle') {
      vectorEditOriginal.value = clone(target)
      vectorEditDirty.value = false
      const commands =
        target.kind === 'rect'
          ? rectToCommands(target)
          : ellipseCommands(target.cx, target.cy, target.r, target.r)
      updateElement(
        target.id,
        {
          id: target.id,
          kind: 'path',
          commands,
        },
        false,
      )
    } else if (target.kind === 'path') {
      vectorEditOriginal.value = null
      vectorEditDirty.value = false
    } else {
      return
    }

    vectorEditId.value = target.id
    selectedId.value = target.id
    selectedAnchorId.value = null
    tool.value = 'select'
    // The selected element is a path now; hide the rect-only corner controls.
    syncCornerMode()
  }

  const exitVectorEdit = (): void => closeVectorEdit()

  const setTool = (next: EditorTool): void => {
    if (next !== 'pen') penPoints.value = []
    if (next !== 'select' && vectorEditId.value) closeVectorEdit()
    tool.value = next
  }

  const duplicateSelected = (): void => {
    const list = selectedElements.value
    if (!list.length) return
    snapshot()
    const copies: string[] = []
    list.forEach((element) => {
      const copy = clone(element)
      copy.id = createElementId()
      if (copy.kind === 'path') {
        copy.commands.forEach((command) => shiftCommand(command, 1, 1))
      } else if (copy.kind === 'rect') {
        copy.x += 1
        copy.y += 1
      } else if (copy.kind === 'circle') {
        copy.cx += 1
        copy.cy += 1
      } else {
        copy.x1 += 1
        copy.y1 += 1
        copy.x2 += 1
        copy.y2 += 1
      }
      elements.value.push(copy)
      copies.push(copy.id)
    })
    selectMany(copies)
  }

  const removeSelected = (): void => {
    if (!selectedIds.value.length) return
    if (vectorEditId.value && selectedIds.value.includes(vectorEditId.value)) {
      closeVectorEdit(false)
    }
    snapshot()
    const removing = new Set(selectedIds.value)
    elements.value = elements.value.filter(
      (element) => !removing.has(element.id),
    )
    selectedId.value = null
    selectedIds.value = []
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
    vectorEditId.value = null
  }

  const clearAll = (): void => {
    if (!elements.value.length) return
    if (vectorEditId.value) closeVectorEdit(false)
    snapshot()
    elements.value = []
    selectedId.value = null
    selectedIds.value = []
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
    penPoints.value = []
  }

  const translateElement = (
    element: EditorElement,
    dx: number,
    dy: number,
  ): EditorElement => {
    const next = clone(element)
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
    } else {
      next.commands.forEach((command) => shiftCommand(command, dx, dy))
    }
    return next
  }

  const nudge = (dx: number, dy: number): void => {
    const element = selected.value
    if (!element) return
    snapshot()

    if (selectedElements.value.length > 1) {
      selectedElements.value.forEach((entry) => {
        updateElement(entry.id, translateElement(entry, dx, dy))
      })
      return
    }

    if (element.kind === 'path') {
      const next = clone(element)
      // Normal mode moves the whole path; points are nudged only while the
      // path is open in the point editor (selected anchors).
      const anchorIds =
        vectorEditId.value === element.id
          ? selectedAnchorIds.value.length > 0
            ? selectedAnchorIds.value
            : selectedAnchorId.value
              ? [selectedAnchorId.value]
              : []
          : []
      // Every selected point moves by the same delta (multi-point arrows).
      const anchorsToMove = pathAnchors(element.commands).filter(
        (entry) => anchorIds.includes(entry.id),
      )
      if (anchorsToMove.length > 0) {
        anchorsToMove.forEach((anchor) => {
          if (anchor.commandIndex === undefined) return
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
        })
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
    selectedIds.value = [element.id]
    tool.value = 'select'
    rememberBaseline(element)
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
      radii: clampRectRadii(defaultRadii.value, { width, height }),
    }
    elements.value.push(element)
    selectedId.value = element.id
    selectedIds.value = [element.id]
    tool.value = 'select'
    rememberBaseline(element)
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
    selectedIds.value = [element.id]
    tool.value = 'select'
    rememberBaseline(element)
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
    selectedIds.value = [element.id]
    selectedAnchorId.value = close ? 'p0end' : `p${commands.length - 1}end`
    tool.value = 'select'
    rememberBaseline(element)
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
      // The split inserts a vertex at commandIndex + 1, so later radii shift.
      if (next.cornerRadii) {
        const shifted: Record<string, number> = {}
        for (const [key, value] of Object.entries(next.cornerRadii)) {
          const at = Number(key)
          shifted[String(at > commandIndex ? at + 1 : at)] = value
        }
        next.cornerRadii = shifted
      }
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
      // Dropping a vertex removes its radius and pulls the later ones back.
      if (next.cornerRadii) {
        const shifted: Record<string, number> = {}
        for (const [key, value] of Object.entries(next.cornerRadii)) {
          const at = Number(key)
          if (at === commandIndex) continue
          shifted[String(at > commandIndex ? at - 1 : at)] = value
        }
        next.cornerRadii = shifted
      }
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
    if (!element || element.kind !== 'rect') return RECT_RADIUS_MAX
    return Math.min(RECT_RADIUS_MAX, element.width / 2, element.height / 2)
  })

  /** The four corners in visual order, for the selected rect or the next one. */
  const cornerRadii = computed<RectRadii>(() => {
    const element = selected.value
    return element?.kind === 'rect' ? rectRadii(element) : defaultRadii.value
  })

  const mixedCorners = computed(
    () => !cornerRadii.value.every((radius) => radius === cornerRadii.value[0]),
  )

  /** Uniform radius. A split rect reports its largest corner. */
  const cornerRadius = computed(() =>
    mixedCorners.value ? Math.max(...cornerRadii.value) : (cornerRadii.value[0] ?? 0),
  )

  /** Selecting a split rect opens the four corner fields so the split is visible. */
  const syncCornerMode = (): void => {
    cornerFieldsVisible.value =
      selected.value?.kind === 'rect' && mixedCorners.value
  }

  const clampRadius = (raw: number): number =>
    roundHundredth(
      Math.min(radiusLimit.value, Math.max(0, Number.isFinite(raw) ? raw : 0)),
    )

  /** Writes a radius set to the selected rect, or to the next rect's defaults. */
  const applyRadii = (radii: RectRadii): void => {
    const element = selected.value
    if (element?.kind === 'rect') {
      if (radii.every((radius, index) => radius === cornerRadii.value[index])) return
      snapshot()
      const next = clone(element)
      next.radii = radii
      updateElement(element.id, next)
      return
    }
    defaultRadii.value = radii
  }

  /** Sets every corner at once — the linked slider and the inspector share it. */
  const setCornerRadius = (raw: number): void => {
    applyRadii(uniformRadii(clampRadius(raw)))
  }

  /** Sets one corner, in visual order: TL, TR, BR, BL. */
  const setCornerRadiusAt = (index: number, raw: number): void => {
    if (index < 0 || index > 3) return
    const radii = [...cornerRadii.value] as RectRadii
    radii[index] = clampRadius(raw)
    if (radii.every((radius, at) => radius === cornerRadii.value[at])) return
    applyRadii(radii)
  }

  /** Shows or hides the four corner fields; the values survive either way. */
  const setCornerFieldsVisible = (value: boolean): void => {
    cornerFieldsVisible.value = value
  }

  /**
   * Bounding box of the element's path geometry: the stroked centerline,
   * stroke width excluded. Curve extrema are measured exactly so handles sit on
   * the widest point of a curve rather than on its control points.
   */
  const boundsOf = (
    element: EditorElement,
  ): { x: number; y: number; width: number; height: number } | null => {
    if (element.kind === 'path') {
      return pathBounds(element.commands)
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
  }

  /** Bounding box of the selection, shared by the Layout fields and the canvas. */
  const elementBounds = computed(() =>
    selected.value ? boundsOf(selected.value) : null,
  )

  /** Union bbox of the whole selection, used by the object handles. */
  const selectionBounds = computed(() => {
    const boxes = selectedElements.value
      .map((element) => boundsOf(element))
      .filter((box): box is NonNullable<typeof box> => box !== null)
    if (!boxes.length) return null
    const x = Math.min(...boxes.map((box) => box.x))
    const y = Math.min(...boxes.map((box) => box.y))
    const right = Math.max(...boxes.map((box) => box.x + box.width))
    const bottom = Math.max(...boxes.map((box) => box.y + box.height))
    return { x, y, width: right - x, height: bottom - y }
  })

  /** Page position of an element (top-left of its bounding box). */
  const positionOf = (
    element: EditorElement,
  ): { x: number; y: number } | null => {
    const box = boundsOf(element)
    return box ? { x: box.x, y: box.y } : null
  }

  /** Shared position of the selection; an axis is undefined when values differ. */
  const selectionPosition = computed<{ x?: number; y?: number }>(() => {
    const positions = selectedElements.value
      .map((element) => positionOf(element))
      .filter((entry): entry is { x: number; y: number } => entry !== null)
    if (!positions.length) return {}
    const xs = positions.map((entry) => entry.x)
    const ys = positions.map((entry) => entry.y)
    const common = (values: number[]): number | undefined =>
      values.every((value) => value === values[0]) ? values[0] : undefined
    return { x: common(xs), y: common(ys) }
  })

  const sameNumber = (a: number, b: number, tolerance = 1e-6): boolean =>
    Math.abs(a - b) <= tolerance

  /** True when every selected element sits exactly at its baseline position. */
  const positionAtBaseline = computed<boolean>(() => {
    const list = selectedElements.value
    if (!list.length) return true
    return list.every((element) => {
      const base = baseline.value?.elements[element.id]
      if (!base) return false
      const current = positionOf(element)
      const original = positionOf(base)
      return (
        !!current &&
        !!original &&
        sameNumber(current.x, original.x) &&
        sameNumber(current.y, original.y)
      )
    })
  })

  /** True when the document color is the one the icon opened with. */
  const colorAtBaseline = computed<boolean>(() => {
    if (!baseline.value) return true
    return color.value.toLowerCase() === baseline.value.color.toLowerCase()
  })

  /** True when the stroke width is the one the icon opened with. */
  const strokeAtBaseline = computed<boolean>(() => {
    if (!baseline.value) return true
    return sameNumber(strokeWidth.value, baseline.value.strokeWidth)
  })

  /** True when the primary selection still has its original size. */
  const layoutAtBaseline = computed<boolean>(() => {
    const element = selected.value
    const base = element && baseline.value?.elements[element.id]
    if (!element || !base) return true
    const current = boundsOf(element)
    const original = boundsOf(base)
    if (!current || !original) return true
    return (
      sameNumber(current.width, original.width, 1e-3) &&
      sameNumber(current.height, original.height, 1e-3)
    )
  })

  /** True when the selected rectangle still has its original corner radii. */
  const radiiAtBaseline = computed<boolean>(() => {
    const element = selected.value
    if (!element || element.kind !== 'rect') return true
    const base = baseline.value?.elements[element.id]
    if (!base || base.kind !== 'rect') return true
    const original = clampRectRadii(base.radii ?? [0, 0, 0, 0], element)
    return original.every((value, index) =>
      sameNumber(value, element.radii[index] ?? 0),
    )
  })

  /** True when the edited vertex still sits where the icon opened with. */
  const vertexPositionAtBaseline = computed<boolean>(() => {
    const path = editingPath.value
    const index = vertexIndex.value
    const base = path && baseline.value?.elements[path.id]
    if (!path || index === null || !base || base.kind !== 'path') return true
    const current = pathCommandEnd(path.commands, index)
    const original = pathCommandEnd(base.commands, index)
    if (!current || !original) return true
    return sameNumber(current.x, original.x) && sameNumber(current.y, original.y)
  })

  /** Moves the whole selection so its top-left lands on `value` on one axis. */
  const setSelectionPosition = (axis: 'x' | 'y', value: number): void => {
    if (!Number.isFinite(value)) return
    const entries = selectedElements.value
      .map((element) => ({ element, position: positionOf(element) }))
      .filter(
        (
          entry,
        ): entry is {
          element: EditorElement
          position: { x: number; y: number }
        } => entry.position !== null,
      )
    if (!entries.length) return
    if (entries.every((entry) => entry.position[axis] === value)) return
    snapshot()
    entries.forEach((entry) => {
      rememberBaseline(entry.element)
      const dx = axis === 'x' ? value - entry.position.x : 0
      const dy = axis === 'y' ? value - entry.position.y : 0
      updateElement(entry.element.id, translateElement(entry.element, dx, dy))
    })
  }

  /** Restores every selected element to the position it had on load. */
  const resetSelectionPosition = (): void => {
    const entries = selectedElements.value
      .map((element) => ({
        element,
        base: baseline.value?.elements[element.id],
      }))
      .filter(
        (entry): entry is { element: EditorElement; base: EditorElement } =>
          !!entry.base,
      )
    if (!entries.length) return
    snapshot()
    entries.forEach(({ element, base }) => {
      updateElement(element.id, clone(base))
    })
  }

interface ElementBox {
    x: number
    y: number
    width: number
    height: number
  }

  /**
   * Maps `element`'s geometry into `target`, used by the object-selection
   * handles. Both boxes describe the path centerline, so the handles follow the
   * stroked line instead of its outer paint edge.
   * Callers own the snapshot.
   */
  const applyResize = (
    element: EditorElement,
    target: ElementBox,
    preserveRadii = false,
  ): void => {
    const source = boundsOf(element)
    if (!source) return
    const geometry: ElementBox = {
      x: target.x,
      y: target.y,
      width: Math.max(0.01, target.width),
      height: Math.max(0.01, target.height),
    }
    const nextWidth = geometry.width
    const nextHeight = geometry.height
    const sx = source.width > 1e-6 ? nextWidth / source.width : 1
    const sy = source.height > 1e-6 ? nextHeight / source.height : 1
    const next = clone(element)

    if (next.kind === 'rect') {
      next.x = geometry.x
      next.y = geometry.y
      next.width = nextWidth
      next.height = nextHeight
      if (!preserveRadii) next.radii = clampRectRadii(next.radii, next)
    } else if (next.kind === 'circle') {
      // A circle stays a circle: use the dominant dragged side for the diameter.
      // Corner drags grow the square from the anchored top-left; edge drags keep
      // the perpendicular axis centered so the grabbed handle follows the cursor.
      const horizontal = Math.abs(nextWidth - source.width)
      const vertical = Math.abs(nextHeight - source.height)
      let side: number
      let boxX = geometry.x
      let boxY = geometry.y
      if (horizontal > 1e-6 && vertical > 1e-6) {
        side = Math.max(nextWidth, nextHeight)
      } else if (horizontal > 1e-6) {
        side = nextWidth
        boxY = source.y + source.height / 2 - side / 2
      } else if (vertical > 1e-6) {
        side = nextHeight
        boxX = source.x + source.width / 2 - side / 2
      } else {
        side = Math.max(source.width, source.height)
      }
      next.r = Math.max(0.01, side / 2)
      next.cx = boxX + side / 2
      next.cy = boxY + side / 2
    } else if (next.kind === 'line') {
      next.x1 = geometry.x + (next.x1 - source.x) * sx
      next.x2 = geometry.x + (next.x2 - source.x) * sx
      next.y1 = geometry.y + (next.y1 - source.y) * sy
      next.y2 = geometry.y + (next.y2 - source.y) * sy
    } else {
      scaleCommands(next.commands, sx, sy, source.x, source.y)
      translateCommands(
        next.commands,
        geometry.x - source.x,
        geometry.y - source.y,
      )
    }
    updateElement(element.id, next)
  }

  /** Resizes every selected object by mapping its box from `initialBox`. */
  const applyResizeSelection = (
    initial: EditorElement[],
    initialBox: { x: number; y: number; width: number; height: number },
    target: { x: number; y: number; width: number; height: number },
  ): void => {
    const sx = initialBox.width > 1e-6 ? target.width / initialBox.width : 1
    const sy = initialBox.height > 1e-6 ? target.height / initialBox.height : 1
    initial.forEach((element) => {
      const box = boundsOf(element)
      if (!box) return
      applyResize(element, {
        x: target.x + (box.x - initialBox.x) * sx,
        y: target.y + (box.y - initialBox.y) * sy,
        width: Math.max(0.01, box.width * sx),
        height: Math.max(0.01, box.height * sy),
      })
    })
  }

  /** The Layout fields resize the selection in place, anchored top-left. */
  const setElementSize = (width: number, height: number): void => {
    const element = selected.value
    const bounds = elementBounds.value
    if (!element || !bounds) return
    const nextWidth = Math.max(0.5, Number.isFinite(width) ? width : bounds.width)
    const nextHeight = Math.max(0.5, Number.isFinite(height) ? height : bounds.height)
    if (
      Math.abs(nextWidth - bounds.width) < 1e-3 &&
      Math.abs(nextHeight - bounds.height) < 1e-3
    ) {
      return
    }
    snapshot()
    // Typed sizes arrive digit by digit; keep the stored radii and let the
    // renderer clamp them, so a temporary "1" never shreds the corner radius.
    applyResize(
      clone(element),
      { x: bounds.x, y: bounds.y, width: nextWidth, height: nextHeight },
      true,
    )
  }

  /** Reset links in the inspector restore the icon's opening values. */
  const resetColor = (): void => {
    if (baseline.value) color.value = baseline.value.color
  }

  const resetStroke = (): void => {
    if (baseline.value) strokeWidth.value = baseline.value.strokeWidth
  }

  const resetLayout = (): void => {
    const element = selected.value
    const baseElement = element && baseline.value?.elements[element.id]
    if (!element || !baseElement) return
    const target = boundsOf(baseElement)
    const current = boundsOf(element)
    if (!target || !current) return
    if (
      sameNumber(target.width, current.width, 1e-3) &&
      sameNumber(target.height, current.height, 1e-3)
    ) {
      return
    }
    snapshot()
    applyResize(clone(element), {
      x: current.x,
      y: current.y,
      width: target.width,
      height: target.height,
    })
  }

  const resetRadii = (): void => {
    const element = selected.value
    const baseElement = element && baseline.value?.elements[element.id]
    if (!element || element.kind !== 'rect') return
    if (!baseElement || baseElement.kind !== 'rect') return
    applyRadii(clampRectRadii(baseElement.radii, element))
  }

  const resetVertexPosition = (): void => {
    const path = editingPath.value
    const index = vertexIndex.value
    const baseElement = path && baseline.value?.elements[path.id]
    if (!path || index === null || !baseElement || baseElement.kind !== 'path') return
    const baseEnd = pathCommandEnd(baseElement.commands, index)
    const current = pathCommandEnd(path.commands, index)
    if (!baseEnd || !current) return
    if (baseEnd.x === current.x && baseEnd.y === current.y) return
    snapshot()
    const next = clone(path)
    movePathAnchor(next.commands, index, baseEnd.x - current.x, baseEnd.y - current.y)
    updateElement(next.id, next)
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
      const radii = rectRadii(element)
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
          const inset = ((radii[index] ?? 0) + 0.35) * Math.SQRT1_2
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

  /** True while the point-editing overlay is open on a path. */
  const vectorEditing = computed(() => vectorEditId.value !== null)

  const editingPath = computed<PathElement | null>(() => {
    const element = selected.value
    return element?.kind === 'path' && element.id === vectorEditId.value
      ? element
      : null
  })

  const selectedAnchor = computed(
    () =>
      anchors.value.find((anchor) => anchor.id === selectedAnchorId.value) ??
      null,
  )

  /** Command index of the picked vertex, when it is a path end point. */
  const vertexIndex = computed<number | null>(() => {
    const anchor = selectedAnchor.value
    return anchor && anchor.kind === 'end'
      ? (anchor.commandIndex ?? null)
      : null
  })

  const vertexPosition = computed(() => {
    const path = editingPath.value
    const index = vertexIndex.value
    if (!path || index === null) return null
    return pathCommandEnd(path.commands, index)
  })

  /** Moves the picked vertex to an absolute position, like Figma's X/Y fields. */
  const setVertexPosition = (x: number, y: number): void => {
    const path = editingPath.value
    const index = vertexIndex.value
    if (!path || index === null) return
    const point = pathCommandEnd(path.commands, index)
    if (!point) return
    const dx = (Number.isFinite(x) ? x : point.x) - point.x
    const dy = (Number.isFinite(y) ? y : point.y) - point.y
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return
    snapshot()
    const next = clone(path)
    movePathAnchor(next.commands, index, dx, dy)
    updateElement(path.id, next)
  }

  /** End points picked while point editing (multi-select aware). */
  const selectedPoints = computed<
    { index: number; x: number; y: number }[]
  >(() => {
    const path = editingPath.value
    if (!path) return []
    const ids = selectedAnchorIds.value.length
      ? selectedAnchorIds.value
      : selectedAnchorId.value
        ? [selectedAnchorId.value]
        : []
    return pathAnchors(path.commands)
      .filter(
        (anchor) =>
          anchor.kind === 'end' &&
          anchor.commandIndex !== undefined &&
          ids.includes(anchor.id),
      )
      .map((anchor) => ({
        index: anchor.commandIndex as number,
        x: anchor.x,
        y: anchor.y,
      }))
  })

  /** Corner data for each picked point; vertices that cannot round have limit 0. */
  const selectedPointsCornerRadii = computed(() => {
    const path = editingPath.value
    if (!path) return []
    return selectedPoints.value.map((entry) => {
      const corner = pathCorner(path.commands, entry.index)
      return {
        index: entry.index,
        radius: path.cornerRadii?.[String(entry.index)] ?? 0,
        limit: corner?.limit ?? 0,
        roundable: corner !== null,
      }
    })
  })

  /** True when at least one picked point is a corner that can take a radius. */
  const selectedPointsRoundable = computed(() =>
    selectedPointsCornerRadii.value.some((entry) => entry.roundable),
  )

  /** True when the picked corners carry different radii, i.e. "Mixed". */
  const selectedPointsRadiusMixed = computed(() => {
    const radii = selectedPointsCornerRadii.value
      .filter((entry) => entry.roundable)
      .map((entry) => entry.radius)
    const first = radii[0] ?? 0
    return radii.some((radius) => !sameNumber(radius, first))
  })

  /** Shared corner radius of the picked corners; null when they differ. */
  const selectedPointsRadius = computed<number | null>(() => {
    const radii = selectedPointsCornerRadii.value
      .filter((entry) => entry.roundable)
      .map((entry) => entry.radius)
    if (!radii.length) return null
    const first = radii[0] ?? 0
    return radii.every((radius) => sameNumber(radius, first)) ? first : null
  })

  /** Largest radius the selected corners can absorb, shared by the input. */
  const selectedPointsRadiusLimit = computed(() => {
    const limits = selectedPointsCornerRadii.value
      .filter((entry) => entry.roundable)
      .map((entry) => entry.limit)
    return limits.length ? Math.min(...limits) : 0
  })

  /** Sets one radius on every picked corner, each clamped to its own limit. */
  const setSelectedPointsRadius = (raw: number): void => {
    const path = editingPath.value
    if (!path) return
    const entries = selectedPointsCornerRadii.value.filter(
      (entry) => entry.roundable,
    )
    if (!entries.length) return
    const value = Math.max(0, Number.isFinite(raw) ? raw : 0)
    const radii = { ...(path.cornerRadii ?? {}) }
    let changed = false
    entries.forEach((entry) => {
      const rounded = roundHundredth(Math.min(entry.limit, value))
      if (rounded === (radii[String(entry.index)] ?? 0)) return
      changed = true
      if (rounded > 0) radii[String(entry.index)] = rounded
      else delete radii[String(entry.index)]
    })
    if (!changed) return
    snapshot()
    const next = clone(path)
    next.cornerRadii = radii
    updateElement(path.id, next)
  }

  /**
   * Radius a picked corner had in the icon as it opened. Primitive baselines
   * (a rect converted for point editing) started with no stored radii, so their
   * sharp corners reset to zero.
   */
  const baselineCornerRadius = (index: number): number => {
    const path = editingPath.value
    const base = path && baseline.value?.elements[path.id]
    if (!base || base.kind !== 'path') return 0
    return base.cornerRadii?.[String(index)] ?? 0
  }

  /** True when every picked corner still has its original radius. */
  const selectedPointsRadiusAtBaseline = computed<boolean>(() => {
    const path = editingPath.value
    const base = path && baseline.value?.elements[path.id]
    if (!path || !base) return true
    return selectedPointsCornerRadii.value
      .filter((entry) => entry.roundable)
      .every((entry) =>
        sameNumber(entry.radius, baselineCornerRadius(entry.index)),
      )
  })

  /** Restores the picked corners to the radii the icon opened with. */
  const resetSelectedPointsRadius = (): void => {
    const path = editingPath.value
    const base = path && baseline.value?.elements[path.id]
    if (!path || !base) return
    const entries = selectedPointsCornerRadii.value.filter(
      (entry) => entry.roundable,
    )
    if (!entries.length) return
    const radii = { ...(path.cornerRadii ?? {}) }
    let changed = false
    entries.forEach((entry) => {
      const original = baselineCornerRadius(entry.index)
      if ((radii[String(entry.index)] ?? 0) === original) return
      changed = true
      if (original > 0) radii[String(entry.index)] = original
      else delete radii[String(entry.index)]
    })
    if (!changed) return
    snapshot()
    const next = clone(path)
    next.cornerRadii = radii
    updateElement(path.id, next)
  }

  /** Bounding box of the picked points, used by the point-edit resize frame. */
  const selectedPointBounds = computed<ElementBox | null>(() => {
    const points = selectedPoints.value
    if (points.length < 2) return null
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const x = Math.min(...xs)
    const y = Math.min(...ys)
    return {
      x,
      y,
      width: Math.max(...xs) - x,
      height: Math.max(...ys) - y,
    }
  })

  /** Scales the picked points (and their handles) from one frame into another. */
  const applyPointsResize = (
    initial: PathElement,
    indices: number[],
    source: ElementBox,
    target: ElementBox,
  ): void => {
    if (!indices.length) return
    const next = clone(initial)
    scalePathPoints(next.commands, indices, source, target)
    updateElement(next.id, next)
  }

  /** Shared picked-point coordinate; an axis is undefined when points differ. */
  const selectedPointPosition = computed<{ x?: number; y?: number }>(() => {
    const points = selectedPoints.value
    if (!points.length) return {}
    const common = (values: number[]): number | undefined =>
      values.every((value) => value === values[0]) ? values[0] : undefined
    return {
      x: common(points.map((point) => point.x)),
      y: common(points.map((point) => point.y)),
    }
  })

  /** Sets every picked point's coordinate on one axis (multi-point typing). */
  const setSelectedPointsPosition = (
    axis: 'x' | 'y',
    value: number,
  ): void => {
    const path = editingPath.value
    const points = selectedPoints.value
    if (!path || !points.length || !Number.isFinite(value)) return
    if (points.every((point) => point[axis] === value)) return
    snapshot()
    const next = clone(path)
    points.forEach((point) => {
      const dx = axis === 'x' ? value - point.x : 0
      const dy = axis === 'y' ? value - point.y : 0
      movePathAnchor(next.commands, point.index, dx, dy)
    })
    updateElement(path.id, next)
  }

  return {
    CANVAS,
    elements,
    selectedId,
    selectedIds,
    selectedAnchorId,
    selectedAnchorIds,
    selectedElements,
    tool,
    strokeWidth,
    color,
    paint,
    defaultRadii,
    cornerFieldsVisible,
    sizeLinked,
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
    cornerRadii,
    mixedCorners,
    elementBounds,
    selectionBounds,
    selectionPosition,
    positionAtBaseline,
    colorAtBaseline,
    strokeAtBaseline,
    layoutAtBaseline,
    radiiAtBaseline,
    vertexPositionAtBaseline,
    setSelectionPosition,
    resetSelectionPosition,
    applyResize,
    applyResizeSelection,
    boundsOf,
    setElementSize,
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
    selectMany,
    selectAnchor,
    selectAnchors,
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
    setCornerRadiusAt,
    setCornerFieldsVisible,
    vectorEditId,
    vectorEditing,
    editingPath,
    selectedAnchor,
    vertexIndex,
    vertexPosition,
    selectedPoints,
    selectedPointsRoundable,
    selectedPointsRadius,
    selectedPointsRadiusMixed,
    selectedPointsRadiusLimit,
    selectedPointsRadiusAtBaseline,
    setSelectedPointsRadius,
    resetSelectedPointsRadius,
    selectedPointBounds,
    applyPointsResize,
    selectedPointPosition,
    setSelectedPointsPosition,
    enterVectorEdit,
    exitVectorEdit,
    setVertexPosition,
    baseline,
    captureBaseline,
    resetColor,
    resetStroke,
    resetLayout,
    resetRadii,
    resetVertexPosition,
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
