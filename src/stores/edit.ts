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
import type { PenPoint, Point } from '@/utils/svg-path'
import {
  RECT_RADIUS_MAX,
  clampRectRadii,
  rectRadii,
  rectToCommands,
  uniformRadii,
} from '@/utils/rect-path'
import { ellipseCommands } from '@/utils/icon-nodes'
import { flipElement, rotateElement } from '@/utils/icon-transform'
import { createElementId, elementsToSvg } from '@/utils/svg-document'
import type { IconChannel, IconPaint } from '@/types/icon'
import {
  channelFlags,
  resolveIconChannels,
  type IconChannelFlags,
} from '@/utils/icon-channels'
import { normalizeDasharray } from '@/utils/element-style'
import { simplifyPathCommands } from '@/utils/path-cleanup'

const CANVAS = 24
const HISTORY_LIMIT = 60
/** New rectangles start nearly square: a 2 unit corner, per the icon spec. */
const DEFAULT_RADIUS = 2

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/**
 * A path vertex with the neighbours and segment indices the smooth/corner
 * toggle needs. `incomingIndex` / `outgoingIndex` are -1 when the vertex is
 * joined by the implicit Z closing edge, which cannot carry a handle.
 */
interface PointEditFrame {
  index: number
  anchor: Point
  previous: Point | null
  next: Point | null
  incomingIndex: number
  outgoingIndex: number
  smooth: boolean
}

/** Rounds to tenths: radii step by 0.1 (arrow keys, sliders). */
const roundHundredth = (value: number): number => Math.round(value * 100) / 100

/** Rounds to 1e-3: keeps generated tangent handles free of float noise. */
const roundThousand = (value: number): number => Math.round(value * 1000) / 1000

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
  const fillColor = ref('#1b1a16')
  const strokeColor = ref('#1b1a16')
  const fillOpacity = ref(1)
  const strokeOpacity = ref(1)
  const paint = ref<IconPaint>('stroke')
  /** Channel state: enabled = the channel exists, visible = eye toggle. */
  const fillEnabled = ref(false)
  const fillVisible = ref(true)
  const strokeEnabled = ref(true)
  const strokeVisible = ref(true)
  const fillActive = computed(() => fillEnabled.value && fillVisible.value)
  const strokeActive = computed(() => strokeEnabled.value && strokeVisible.value)
  /** Corner radii the next rectangle is born with; each corner is editable. */
  const defaultRadii = ref<RectRadii>(uniformRadii(DEFAULT_RADIUS))
  /** Whether the radius panel shows the four corners separately. */
  const cornerFieldsVisible = ref(false)
  /** Inspector lock: width and height resize together on the canvas. */
  const sizeLinked = ref(false)

  const showGrid = ref(true)
  const showGuides = ref(true)
  const snap = ref(true)
  const snapStep = ref(0.5)

  const penPoints = ref<PenPoint[]>([])
  const penCursor = ref<{ x: number; y: number } | null>(null)

  const past = ref<string[]>([])
  const future = ref<string[]>([])

  /** Values the icon opened with; the inspector's Reset links restore them. */
  type BaselineSnapshot = {
    fillEnabled: boolean
    fillVisible: boolean
    strokeEnabled: boolean
    strokeVisible: boolean
    fillColor: string
    strokeColor: string
    fillOpacity: number
    strokeOpacity: number
    strokeWidth: number
    elements: Record<string, EditorElement>
  }
  const baseline = ref<BaselineSnapshot | null>(null)

  const captureBaseline = (): void => {
    baseline.value = {
      fillEnabled: fillEnabled.value,
      fillVisible: fillVisible.value,
      strokeEnabled: strokeEnabled.value,
      strokeVisible: strokeVisible.value,
      fillColor: fillColor.value,
      strokeColor: strokeColor.value,
      fillOpacity: fillOpacity.value,
      strokeOpacity: strokeOpacity.value,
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

  /**
   * Whole-object opacity (0–1) of every selected element, defaulting to 1 when
   * an element carries no explicit opacity. Empty when nothing is selected.
   */
  const selectedOpacityValues = computed<number[]>(() =>
    selectedElements.value.map((element) => element.style?.opacity ?? 1),
  )

  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)

  /** Nesting depth of a continuous edit; while positive snapshot() coalesces. */
  let historyHoldDepth = 0
  /** Document state captured by the first snapshot() inside the current hold. */
  let holdBaseline: string | null = null

  const pushHistory = (state: string): void => {
    // A gesture that ends where it started (or a no-op edit) must not cost an
    // undo press: the document it would restore is already on the stack top.
    if (past.value[past.value.length - 1] === state) return
    past.value.push(state)
    if (past.value.length > HISTORY_LIMIT) past.value.shift()
    future.value = []
  }

  /**
   * Records the document before an edit. During a hold (a drag, a resize
   * gesture) only the first call keeps a baseline, so the whole gesture ends up
   * as one undo step.
   */
  const snapshot = (): void => {
    if (historyHoldDepth > 0) {
      if (holdBaseline === null) holdBaseline = JSON.stringify(elements.value)
      return
    }
    pushHistory(JSON.stringify(elements.value))
  }

  const clearHistoryHold = (): void => {
    historyHoldDepth = 0
    holdBaseline = null
  }

  /** Starts a continuous edit whose edits collapse into one undo step. */
  const beginHistoryHold = (): void => {
    historyHoldDepth += 1
  }

  /**
   * Ends one level of a continuous edit. The outermost end pushes the pre-edit
   * state once, and only when the document actually changed.
   */
  const endHistoryHold = (): void => {
    if (historyHoldDepth === 0) return
    historyHoldDepth -= 1
    if (historyHoldDepth > 0) return
    const baseline = holdBaseline
    holdBaseline = null
    if (baseline === null) return
    if (baseline === JSON.stringify(elements.value)) return
    pushHistory(baseline)
  }

  const restore = (raw: string): void => {
    clearHistoryHold()
    elements.value = JSON.parse(raw) as EditorElement[]
    if (!elements.value.some((element) => element.id === selectedId.value)) {
      selectedId.value = elements.value[0]?.id ?? null
    }
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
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
    syncCornerMode()
  }

  const undo = (): void => {
    clearHistoryHold()
    const previous = past.value.pop()
    if (!previous) return
    future.value.push(JSON.stringify(elements.value))
    restore(previous)
  }

  const redo = (): void => {
    clearHistoryHold()
    const next = future.value.pop()
    if (!next) return
    past.value.push(JSON.stringify(elements.value))
    restore(next)
  }

  /** Replace the working document, e.g. when a page loads an existing icon. */
  const load = (
    next: EditorElement[],
    nextPaint: IconPaint = 'stroke',
    nextChannels?: IconChannelFlags,
  ): void => {
    elements.value = clone(next)
    paint.value = nextPaint
    const resolved = resolveIconChannels({ ...nextChannels, paint: nextPaint })
    fillEnabled.value = resolved.fillEnabled
    fillVisible.value = resolved.fillVisible
    strokeEnabled.value = resolved.strokeEnabled
    strokeVisible.value = resolved.strokeVisible
    selectedId.value = null
    selectedIds.value = []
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
    clearHistoryHold()
    syncCornerMode()
  }

  /** Blank document: Edit always opens empty. */
  const reset = (): void => {
    load([])
  }

  const setChannelEnabled = (channel: IconChannel, enabled: boolean): void => {
    if (channel === 'fill') fillEnabled.value = enabled
    else strokeEnabled.value = enabled
  }

  const setChannelVisible = (channel: IconChannel, visible: boolean): void => {
    if (channel === 'fill') fillVisible.value = visible
    else strokeVisible.value = visible
  }

  /** "Adding" a channel enables it and makes it visible again. */
  const addChannel = (channel: IconChannel): void => {
    setChannelEnabled(channel, true)
    setChannelVisible(channel, true)
  }

  /** Deleting a channel disables it; values and visibility stay for re-adding. */
  const removeChannel = (channel: IconChannel): void => {
    setChannelEnabled(channel, false)
  }

  const toggleChannelVisible = (channel: IconChannel): void => {
    setChannelVisible(
      channel,
      channel === 'fill' ? !fillVisible.value : !strokeVisible.value,
    )
  }

  const fillChannelAtBaseline = computed<boolean>(() => {
    const base = baseline.value
    if (!base) return true
    return (
      fillEnabled.value === base.fillEnabled &&
      fillVisible.value === base.fillVisible
    )
  })

  const strokeChannelAtBaseline = computed<boolean>(() => {
    const base = baseline.value
    if (!base) return true
    return (
      strokeEnabled.value === base.strokeEnabled &&
      strokeVisible.value === base.strokeVisible
    )
  })

  const resetFillChannel = (): void => {
    const base = baseline.value
    if (!base) return
    fillEnabled.value = base.fillEnabled
    fillVisible.value = base.fillVisible
  }

  const resetStrokeChannel = (): void => {
    const base = baseline.value
    if (!base) return
    strokeEnabled.value = base.strokeEnabled
    strokeVisible.value = base.strokeVisible
  }

  /** Applies a style patch to every selected element in one undo step. */
  const patchSelectedStyle = (
    patch: (style: NonNullable<EditorElement['style']>) => boolean,
    changed: (element: EditorElement) => boolean,
  ): void => {
    const targets = selectedElements.value.filter(changed)
    if (!targets.length) return
    snapshot()
    for (const element of targets) {
      const next = clone(element)
      const style = { ...(next.style ?? {}) }
      if (!patch(style)) continue
      const nextStyle = Object.keys(style).length ? style : undefined
      next.style = nextStyle
      updateElement(next.id, next, false)
    }
  }

  const selectedPaths = computed(() =>
    selectedElements.value.filter(
      (element): element is PathElement => element.kind === 'path',
    ),
  )

  const selectionFillRule = computed<'nonzero' | 'evenodd' | 'mixed'>(() => {
    const paths = selectedPaths.value
    if (!paths.length) return 'nonzero'
    const first = paths[0]?.fillRule ?? 'nonzero'
    return paths.every((path) => (path.fillRule ?? 'nonzero') === first)
      ? first
      : 'mixed'
  })

  const setSelectionFillRule = (rule: 'nonzero' | 'evenodd'): void => {
    const paths = selectedPaths.value.filter(
      (path) => (path.fillRule ?? 'nonzero') !== rule,
    )
    if (!paths.length) return
    snapshot()
    for (const path of paths) {
      const next = clone(path)
      if (rule === 'evenodd') next.fillRule = 'evenodd'
      else delete next.fillRule
      updateElement(next.id, next, false)
    }
  }

  const selectedCaps = computed<string[]>(() =>
    selectedElements.value.map((element) => element.style?.strokeLinecap ?? 'round'),
  )
  const selectedJoins = computed<string[]>(() =>
    selectedElements.value.map((element) => element.style?.strokeLinejoin ?? 'round'),
  )
  const selectedDashes = computed<string[]>(() =>
    selectedElements.value.map((element) => element.style?.strokeDasharray ?? ''),
  )
  const commonValue = (values: string[]): string | 'mixed' => {
    if (!values.length) return 'mixed'
    return values.every((value) => value === values[0]) ? values[0]! : 'mixed'
  }
  const selectionStrokeCap = computed(() => commonValue(selectedCaps.value))
  const selectionStrokeJoin = computed(() => commonValue(selectedJoins.value))
  const selectionStrokeDasharray = computed(() => commonValue(selectedDashes.value))

  const setSelectionStrokeLinecap = (cap: NonNullable<NonNullable<EditorElement['style']>['strokeLinecap']>): void => {
    patchSelectedStyle(
      (style) => {
        if (cap === 'round') {
          if (style.strokeLinecap === undefined) return false
          delete style.strokeLinecap
          return true
        }
        if (style.strokeLinecap === cap) return false
        style.strokeLinecap = cap
        return true
      },
      (element) => (element.style?.strokeLinecap ?? 'round') !== cap,
    )
  }

  const setSelectionStrokeLinejoin = (join: NonNullable<NonNullable<EditorElement['style']>['strokeLinejoin']>): void => {
    patchSelectedStyle(
      (style) => {
        if (join === 'round') {
          if (style.strokeLinejoin === undefined) return false
          delete style.strokeLinejoin
          return true
        }
        if (style.strokeLinejoin === join) return false
        style.strokeLinejoin = join
        return true
      },
      (element) => (element.style?.strokeLinejoin ?? 'round') !== join,
    )
  }

  const setSelectionStrokeDasharray = (value: string): void => {
    const normalized = normalizeDasharray(value)
    patchSelectedStyle(
      (style) => {
        if (!normalized) {
          if (style.strokeDasharray === undefined) return false
          delete style.strokeDasharray
          return true
        }
        if (style.strokeDasharray === normalized) return false
        style.strokeDasharray = normalized
        return true
      },
      (element) => (element.style?.strokeDasharray ?? '') !== normalized,
    )
  }

  /** Closes an open path or opens a closed one; returns false when nothing changed. */
  const togglePathClosed = (element: PathElement): boolean => {
    if (element.rawD && !element.commands.length) return false
    const commands = element.commands.map((command) => ({
      type: command.type,
      params: [...command.params],
    })) as PathCommand[]
    const last = commands[commands.length - 1]
    if (last?.type === 'Z') commands.pop()
    else if (commands.length) commands.push({ type: 'Z', params: [] })
    else return false
    const next = clone(element)
    next.commands = commands
    delete next.cornerRadii
    updateElement(next.id, next)
    return true
  }

  const toggleSelectedPathClosed = (): void => {
    const paths = selectedPaths.value.filter((path) => {
      const last = path.commands[path.commands.length - 1]
      return !(path.rawD && !path.commands.length) && last?.type !== 'Z'
    })
    const closed = selectedPaths.value.filter((path) => {
      const last = path.commands[path.commands.length - 1]
      return !(path.rawD && !path.commands.length) && last?.type === 'Z'
    })
    const targets = closed.length >= paths.length ? closed : paths
    if (!targets.length) return
    snapshot()
    for (const path of targets) togglePathClosed(path)
  }

  /** Simplifies selected paths; returns how many redundant commands were dropped. */
  const simplifySelectedPaths = (): number => {
    const targets = selectedPaths.value.filter(
      (path) => !(path.rawD && !path.commands.length),
    )
    const nexts: { element: PathElement; next: PathElement; removed: number }[] = []
    let total = 0
    for (const path of targets) {
      const result = simplifyPathCommands(path.commands)
      if (result.removed <= 0) continue
      const next = clone(path)
      next.commands = result.commands
      delete next.cornerRadii
      nexts.push({ element: path, next, removed: result.removed })
      total += result.removed
    }
    if (!nexts.length) return 0
    snapshot()
    for (const entry of nexts) updateElement(entry.next.id, entry.next)
    return total
  }

  /** Centers all visible artwork inside the 24 × 24 artboard. */
  const centerContent = (): boolean => {
    const visible = elements.value.filter((element) => !element.hidden)
    const boxes = visible.map((element) => ({ element, box: boundsOf(element) }))
      .filter((entry): entry is { element: EditorElement; box: { x: number; y: number; width: number; height: number } } => Boolean(entry.box))
    if (!boxes.length) return false
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const { box } of boxes) {
      minX = Math.min(minX, box.x)
      minY = Math.min(minY, box.y)
      maxX = Math.max(maxX, box.x + box.width)
      maxY = Math.max(maxY, box.y + box.height)
    }
    const dx = roundThousand(CANVAS / 2 - (minX + maxX) / 2)
    const dy = roundThousand(CANVAS / 2 - (minY + maxY) / 2)
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return false
    snapshot()
    if (vectorEditId.value) closeVectorEdit(false)
    for (const { element } of boxes) {
      updateElement(element.id, translateElement(element, dx, dy))
    }
    return true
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

  /** Hides an object: hidden elements are still editable but not saved. */
  const setElementHidden = (id: string, hidden: boolean): void => {
    const element = elements.value.find((entry) => entry.id === id)
    if (!element) return
    const next = clone(element)
    if (hidden) next.hidden = true
    else delete next.hidden
    if (next.hidden === element.hidden) return
    snapshot()
    updateElement(id, next)
  }

  /** Locks an object: the canvas ignores pointer input for it while locked. */
  const setElementLocked = (id: string, locked: boolean): void => {
    const element = elements.value.find((entry) => entry.id === id)
    if (!element) return
    const next = clone(element)
    if (locked) next.locked = true
    else delete next.locked
    if (next.locked === element.locked) return
    snapshot()
    updateElement(id, next)
  }

  /**
   * Sets the whole-object opacity (element.style.opacity, 0–1) of every
   * selected element in one history step. `1` removes the override so the
   * element reads as fully opaque without a redundant attribute.
   */
  const setSelectionOpacity = (opacity: number): void => {
    const clamped = Math.min(1, Math.max(0, opacity))
    const rounded = roundThousand(clamped)
    const targets = elements.value.filter((entry) =>
      selectedIds.value.includes(entry.id),
    )
    if (!targets.length) return
    const pending: { element: EditorElement; next: EditorElement }[] = []
    for (const element of targets) {
      const next = clone(element)
      const style = { ...(next.style ?? {}) }
      if (rounded >= 1 - 0.0005) delete style.opacity
      else style.opacity = rounded
      const nextStyle = Object.keys(style).length ? style : undefined
      const same = (nextStyle?.opacity ?? 1) === (element.style?.opacity ?? 1)
      if (same) continue
      next.style = nextStyle
      pending.push({ element, next })
    }
    if (!pending.length) return
    snapshot()
    for (const { element, next } of pending) {
      updateElement(element.id, next, false)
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
        ...(target.style ? { style: { ...target.style } } : {}),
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
          ...(target.style ? { style: { ...target.style } } : {}),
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
    // Only the path open in point editing may lose a vertex; otherwise Delete
    // on the canvas falls through to removing the whole object.
    if (
      !element ||
      element.kind !== 'path' ||
      element.id !== vectorEditId.value
    ) {
      return
    }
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

  /**
   * Deletes every picked point of the point-edited path in one undo step.
   * Movetos are guarded and a path never drops below one moveto plus one
   * drawable point; the stale anchor selection is cleared afterwards.
   */
  const deleteSelectedPoints = (): void => {
    const path = editingPath.value
    if (!path) return
    const ids = selectedAnchorIds.value.length
      ? selectedAnchorIds.value
      : selectedAnchorId.value
        ? [selectedAnchorId.value]
        : []
    if (!ids.length) return
    const indices = new Set<number>()
    pathAnchors(path.commands).forEach((anchor) => {
      if (anchor.kind !== 'end' || anchor.commandIndex === undefined) return
      if (ids.includes(anchor.id)) indices.add(anchor.commandIndex)
    })
    if (!indices.size) return
    const next = clone(path)
    const removed: number[] = []
    ;[...indices]
      .sort((a, b) => b - a)
      .forEach((index) => {
        const command = next.commands[index]
        if (!command || command.type === 'M' || command.type === 'Z') return
        // One moveto plus one drawable point is the minimum a path may keep.
        const drawable = next.commands.filter(
          (entry) => entry.type !== 'Z',
        ).length
        if (drawable <= 2) return
        if (removeCommand(next.commands, index)) removed.push(index)
      })
    if (!removed.length) return
    if (path.cornerRadii) {
      // Remaining radii keys were vertex indices; renumber them in place.
      const removedSet = new Set(removed)
      const remapped = new Map<number, number>()
      let cursor = 0
      path.commands.forEach((_, oldIndex) => {
        if (removedSet.has(oldIndex)) return
        remapped.set(oldIndex, cursor)
        cursor += 1
      })
      const radii: Record<string, number> = {}
      Object.entries(path.cornerRadii).forEach(([key, value]) => {
        const oldIndex = Number(key)
        if (removedSet.has(oldIndex)) return
        const mapped = remapped.get(oldIndex)
        if (mapped !== undefined) radii[String(mapped)] = value
      })
      if (Object.keys(radii).length) next.cornerRadii = radii
      else delete next.cornerRadii
    }
    snapshot()
    updateElement(path.id, next)
    selectedAnchorId.value = null
    selectedAnchorIds.value = []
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

  /** True when the document fill colour is the one the icon opened with. */
  const fillColorAtBaseline = computed<boolean>(() => {
    if (!baseline.value) return true
    return fillColor.value.toLowerCase() === baseline.value.fillColor.toLowerCase()
  })

  /** True when the document stroke colour is the one the icon opened with. */
  const strokeColorAtBaseline = computed<boolean>(() => {
    if (!baseline.value) return true
    return strokeColor.value.toLowerCase() === baseline.value.strokeColor.toLowerCase()
  })

  const fillOpacityAtBaseline = computed<boolean>(() => {
    if (!baseline.value) return true
    return sameNumber(fillOpacity.value, baseline.value.fillOpacity)
  })

  const strokeOpacityAtBaseline = computed<boolean>(() => {
    if (!baseline.value) return true
    return sameNumber(strokeOpacity.value, baseline.value.strokeOpacity)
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

  /**
   * Sets the selection's box from the inspector fields. `x`/`y` move the whole
   * group by one shared delta; `width`/`height` scale it about the box's
   * top-left (a single object resizes exactly, with the usual 0.5 minimum).
   * Omitted axes keep their current value.
   */
  const setSelectionBox = (box: {
    x?: number
    y?: number
    width?: number
    height?: number
  }): void => {
    const entries = selectedElements.value
    const bounds = selectionBounds.value
    if (!entries.length || !bounds) return
    const pick = (value: number | undefined, fallback: number): number =>
      value !== undefined && Number.isFinite(value) ? value : fallback
    const targetX = pick(box.x, bounds.x)
    const targetY = pick(box.y, bounds.y)
    const targetWidth = pick(box.width, bounds.width)
    const targetHeight = pick(box.height, bounds.height)
    if (
      sameNumber(targetX, bounds.x) &&
      sameNumber(targetY, bounds.y) &&
      sameNumber(targetWidth, bounds.width) &&
      sameNumber(targetHeight, bounds.height)
    ) {
      return
    }
    snapshot()
    if (entries.length === 1) {
      // Matches setElementSize: typed sizes keep stored radii.
      applyResize(
        clone(entries[0]!),
        {
          x: targetX,
          y: targetY,
          width: Math.max(0.5, targetWidth),
          height: Math.max(0.5, targetHeight),
        },
        true,
      )
      return
    }
    entries.forEach((element) => rememberBaseline(element))
    applyResizeSelection(
      entries.map((element) => clone(element)),
      bounds,
      {
        x: targetX,
        y: targetY,
        width: Math.max(0.01, targetWidth),
        height: Math.max(0.01, targetHeight),
      },
    )
  }

  /**
   * Aligns every selected object to the selection box; the box itself does not
   * move, so picking the outermost object keeps it fixed.
   */
  const alignSelection = (
    mode:
      | 'left'
      | 'center-x'
      | 'right'
      | 'top'
      | 'center-y'
      | 'bottom',
  ): void => {
    const bounds = selectionBounds.value
    if (!bounds || !selectedElements.value.length) return
    const pending = selectedElements.value
      .map((element) => {
        const box = boundsOf(element)
        if (!box) return null
        let dx = 0
        let dy = 0
        switch (mode) {
          case 'left':
            dx = bounds.x - box.x
            break
          case 'center-x':
            dx = bounds.x + bounds.width / 2 - (box.x + box.width / 2)
            break
          case 'right':
            dx = bounds.x + bounds.width - (box.x + box.width)
            break
          case 'top':
            dy = bounds.y - box.y
            break
          case 'center-y':
            dy = bounds.y + bounds.height / 2 - (box.y + box.height / 2)
            break
          case 'bottom':
            dy = bounds.y + bounds.height - (box.y + box.height)
            break
        }
        return sameNumber(dx, 0) && sameNumber(dy, 0)
          ? null
          : { element, dx, dy }
      })
      .filter(
        (move): move is { element: EditorElement; dx: number; dy: number } =>
          move !== null,
      )
    if (!pending.length) return
    snapshot()
    pending.forEach(({ element, dx, dy }) => {
      rememberBaseline(element)
      updateElement(element.id, translateElement(element, dx, dy))
    })
  }

  /**
   * Spreads the selected objects evenly on one axis: the first and last keep
   * their place, the objects between them get equal gaps. Needs >= 3 objects.
   */
  const distributeSelection = (axis: 'x' | 'y'): void => {
    const boxes = selectedElements.value
      .map((element) => ({ element, box: boundsOf(element) }))
      .filter(
        (entry): entry is { element: EditorElement; box: ElementBox } =>
          entry.box !== null,
      )
    if (boxes.length < 3) return
    const startKey = axis === 'x' ? 'x' : 'y'
    const sizeKey = axis === 'x' ? 'width' : 'height'
    const sorted = [...boxes].sort((a, b) => a.box[startKey] - b.box[startKey])
    const first = sorted[0]!
    const last = sorted[sorted.length - 1]!
    const span = last.box[startKey] + last.box[sizeKey] - first.box[startKey]
    const total = sorted.reduce((sum, entry) => sum + entry.box[sizeKey], 0)
    const gap = (span - total) / (sorted.length - 1)
    let cursor = first.box[startKey]
    const pending = sorted
      .map((entry) => {
        const target = cursor
        cursor += entry.box[sizeKey] + gap
        const delta = target - entry.box[startKey]
        return sameNumber(delta, 0)
          ? null
          : {
              element: entry.element,
              dx: axis === 'x' ? delta : 0,
              dy: axis === 'y' ? delta : 0,
            }
      })
      .filter(
        (move): move is { element: EditorElement; dx: number; dy: number } =>
          move !== null,
      )
    if (!pending.length) return
    snapshot()
    pending.forEach(({ element, dx, dy }) => {
      rememberBaseline(element)
      updateElement(element.id, translateElement(element, dx, dy))
    })
  }

  /** Replaces the layer order, skipping the snapshot when nothing moved. */
  const commitLayerOrder = (list: EditorElement[]): void => {
    if (
      list.every(
        (element, index) => element.id === elements.value[index]?.id,
      )
    ) {
      return
    }
    snapshot()
    elements.value = list
  }

  /** Raises the selected objects one layer, keeping their relative order. */
  const raiseSelection = (): void => {
    if (!selectedIds.value.length) return
    const selectedSet = new Set(selectedIds.value)
    const list = elements.value.slice()
    for (let index = list.length - 2; index >= 0; index -= 1) {
      const current = list[index]!
      const next = list[index + 1]!
      if (selectedSet.has(current.id) && !selectedSet.has(next.id)) {
        list[index] = next
        list[index + 1] = current
      }
    }
    commitLayerOrder(list)
  }

  /** Lowers the selected objects one layer, keeping their relative order. */
  const lowerSelection = (): void => {
    if (!selectedIds.value.length) return
    const selectedSet = new Set(selectedIds.value)
    const list = elements.value.slice()
    for (let index = 1; index < list.length; index += 1) {
      const current = list[index]!
      const previous = list[index - 1]!
      if (selectedSet.has(current.id) && !selectedSet.has(previous.id)) {
        list[index - 1] = current
        list[index] = previous
      }
    }
    commitLayerOrder(list)
  }

  /** Puts every selected object on top (later in the array paints on top). */
  const bringSelectionToFront = (): void => {
    if (!selectedIds.value.length) return
    const selectedSet = new Set(selectedIds.value)
    const selected = elements.value.filter((entry) =>
      selectedSet.has(entry.id),
    )
    const rest = elements.value.filter((entry) => !selectedSet.has(entry.id))
    commitLayerOrder([...rest, ...selected])
  }

  /** Puts every selected object on the bottom, keeping their order. */
  const sendSelectionToBack = (): void => {
    if (!selectedIds.value.length) return
    const selectedSet = new Set(selectedIds.value)
    const selected = elements.value.filter((entry) =>
      selectedSet.has(entry.id),
    )
    const rest = elements.value.filter((entry) => !selectedSet.has(entry.id))
    commitLayerOrder([...selected, ...rest])
  }

  /**
   * Bakes a rotation about the selection box center. Every object becomes a
   * path: primitives are flattened to cubics/lines first so the transform can
   * be applied to the command list directly.
   */
  const rotateSelection = (degrees: number): void => {
    if (!Number.isFinite(degrees)) return
    const normalized = ((degrees % 360) + 360) % 360
    if (normalized < 1e-9 || 360 - normalized < 1e-9) return
    const bounds = selectionBounds.value
    if (!bounds || !selectedElements.value.length) return
    const centerX = bounds.x + bounds.width / 2
    const centerY = bounds.y + bounds.height / 2
    const pending = selectedElements.value
      .map((element) => ({
        element,
        path: rotateElement(element, degrees, centerX, centerY),
      }))
      .filter(
        (entry): entry is { element: EditorElement; path: PathElement } =>
          entry.path !== null,
      )
    if (!pending.length) return
    snapshot()
    pending.forEach(({ element, path }) => {
      updateElement(element.id, path)
    })
    // Point editing may be open on one of these paths.
    syncCornerMode()
  }

  /** Mirrors every selected object about the selection box center line. */
  const flipSelection = (axis: 'horizontal' | 'vertical'): void => {
    const bounds = selectionBounds.value
    if (!bounds || !selectedElements.value.length) return
    const centerX = bounds.x + bounds.width / 2
    const centerY = bounds.y + bounds.height / 2
    const pending = selectedElements.value
      .map((element) => ({
        element,
        path: flipElement(element, axis, centerX, centerY),
      }))
      .filter(
        (entry): entry is { element: EditorElement; path: PathElement } =>
          entry.path !== null,
      )
    if (!pending.length) return
    snapshot()
    pending.forEach(({ element, path }) => {
      updateElement(element.id, path)
    })
    syncCornerMode()
  }

  /** Reset links in the inspector restore the icon's opening values. */
  const resetFillColor = (): void => {
    if (baseline.value) fillColor.value = baseline.value.fillColor
  }

  const resetStrokeColor = (): void => {
    if (baseline.value) strokeColor.value = baseline.value.strokeColor
  }

  const resetFillOpacity = (): void => {
    if (baseline.value) fillOpacity.value = baseline.value.fillOpacity
  }

  const resetStrokeOpacity = (): void => {
    if (baseline.value) strokeOpacity.value = baseline.value.strokeOpacity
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
    // Hidden objects are working state; the saved SVG only contains visible ones.
    elementsToSvg(
      elements.value.filter((element) => !element.hidden),
      strokeWidth.value,
      {
        paint: paint.value,
        fillActive: fillActive.value,
        strokeActive: strokeActive.value,
        fillColor: fillColor.value,
        strokeColor: strokeColor.value,
        fillOpacity: fillOpacity.value,
        strokeOpacity: strokeOpacity.value,
      },
    ),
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

  /** End anchors picked in point editing, shared by the smooth helpers. */
  const selectedEndAnchors = computed<EditorAnchor[]>(() => {
    const path = editingPath.value
    if (!path) return []
    const ids = selectedAnchorIds.value.length
      ? selectedAnchorIds.value
      : selectedAnchorId.value
        ? [selectedAnchorId.value]
        : []
    if (!ids.length) return []
    return pathAnchors(path.commands).filter(
      (anchor) =>
        anchor.kind === 'end' &&
        anchor.commandIndex !== undefined &&
        ids.includes(anchor.id),
    )
  })

  /**
   * Neighbourhood of one path vertex, used by the smooth/corner toggle. The
   * segment coming into the vertex starts at `previous`; the one leaving ends
   * at `next`. `smooth` means a real tangent handle already exists on either
   * side (a control point sitting on the vertex does not count).
   */
  const pointEditFrame = (
    commands: PathCommand[],
    index: number,
  ): PointEditFrame | null => {
    const anchor = pathCommandEnd(commands, index)
    if (!anchor) return null
    const closed = commands[commands.length - 1]?.type === 'Z'
    let incomingIndex = index > 0 ? index : closed ? commands.length - 2 : -1
    if (incomingIndex >= 0) {
      const end = pathCommandEnd(commands, incomingIndex)
      if (
        !end ||
        !sameNumber(end.x, anchor.x) ||
        !sameNumber(end.y, anchor.y)
      ) {
        incomingIndex = -1
      }
    }
    const outgoing = commands[index + 1]
    const outgoingIndex =
      outgoing && outgoing.type !== 'Z' ? index + 1 : -1
    const previous =
      incomingIndex > 0 ? pathCommandEnd(commands, incomingIndex - 1) : null
    const next =
      outgoingIndex >= 0 ? pathCommandEnd(commands, outgoingIndex) : null
    const incomingCommand =
      incomingIndex >= 0 ? commands[incomingIndex] : undefined
    const outgoingCommand =
      outgoingIndex >= 0 ? commands[outgoingIndex] : undefined
    // A handle counts only when it actually bends away from the neighbouring
    // chord: an L -> C conversion keeps one control point on the straight
    // chord, which must not read as "smooth".
    const hasHandle = (
      command: PathCommand | undefined,
      offset: number,
    ): boolean => {
      if (command?.type !== 'C') return false
      const hx = (command.params[offset] ?? 0) - anchor.x
      const hy = (command.params[offset + 1] ?? 0) - anchor.y
      const handleLength = Math.hypot(hx, hy)
      if (handleLength < 1e-6) return false
      const chord =
        offset === 2
          ? { x: anchor.x - (previous?.x ?? anchor.x), y: anchor.y - (previous?.y ?? anchor.y) }
          : { x: (next?.x ?? anchor.x) - anchor.x, y: (next?.y ?? anchor.y) - anchor.y }
      const chordLength = Math.hypot(chord.x, chord.y)
      if (chordLength < 1e-6) return false
      return Math.abs(hx * chord.y - hy * chord.x) / (handleLength * chordLength) > 1e-6
    }
    return {
      index,
      anchor,
      previous: previous ?? null,
      next: next ?? null,
      incomingIndex,
      outgoingIndex,
      smooth: hasHandle(incomingCommand, 2) || hasHandle(outgoingCommand, 0),
    }
  }

  /** True when every picked end point already has tangent handles. */
  const selectedPointsSmooth = computed<boolean>(() => {
    const path = editingPath.value
    if (!path) return false
    const frames = selectedEndAnchors.value
      .map((anchor) =>
        pointEditFrame(path.commands, anchor.commandIndex ?? -1),
      )
      .filter((frame): frame is PointEditFrame => frame !== null)
    return frames.length > 0 && frames.every((frame) => frame.smooth)
  })

  /** True when the picked points mix smooth and corner vertices. */
  const selectedPointsSmoothMixed = computed<boolean>(() => {
    const path = editingPath.value
    if (!path) return false
    const states = selectedEndAnchors.value
      .map((anchor) =>
        pointEditFrame(path.commands, anchor.commandIndex ?? -1),
      )
      .filter((frame): frame is PointEditFrame => frame !== null)
      .map((frame) => frame.smooth)
    return states.some(Boolean) && states.some((state) => !state)
  })

  /** Shared coordinate of the picked points; both undefined for a mixed set. */
  const selectedPointsSmoothPosition = computed<{ x?: number; y?: number }>(
    () => {
      const path = editingPath.value
      if (!path) return {}
      const points = selectedEndAnchors.value
        .map((anchor) =>
          pointEditFrame(path.commands, anchor.commandIndex ?? -1),
        )
        .filter((frame): frame is PointEditFrame => frame !== null)
        .map((frame) => frame.anchor)
      if (!points.length) return {}
      const common = (values: number[]): number | undefined =>
        values.every((value) => sameNumber(value, values[0] ?? 0))
          ? values[0]
          : undefined
      return {
        x: common(points.map((point) => point.x)),
        y: common(points.map((point) => point.y)),
      }
    },
  )

  /**
   * Toggles the picked end points between smooth and corner. Vertices that
   * already carry tangent handles lose them; corners gain mirrored handles
   * derived from the neighbouring points' direction (reach = one third of the
   * shorter neighbouring segment). One undo step per call.
   *
   * Corner radii: a vertex that becomes smooth can no longer be rounded, so its
   * `cornerRadii` key is dropped; turning it back into a corner leaves it
   * sharp. Vertices joined by the implicit Z closing edge cannot take handles
   * and are left untouched.
   */
  const togglePointsSmooth = (): void => {
    const path = editingPath.value
    if (!path || !selectedEndAnchors.value.length) return
    const frames = selectedEndAnchors.value
      .map((anchor) =>
        pointEditFrame(path.commands, anchor.commandIndex ?? -1),
      )
      .filter((frame): frame is PointEditFrame => frame !== null)
    if (!frames.length) return
    const next = clone(path)
    let changed = false
    const dropRadius = (index: number): void => {
      if (!next.cornerRadii) return
      const key = String(index)
      if (!(key in next.cornerRadii)) return
      delete next.cornerRadii[key]
      if (!Object.keys(next.cornerRadii).length) delete next.cornerRadii
    }
    frames.forEach((frame) => {
      const { anchor, previous, next: ahead, incomingIndex, outgoingIndex } =
        frame
      const incoming =
        incomingIndex >= 0 ? next.commands[incomingIndex] : undefined
      const outgoing =
        outgoingIndex >= 0 ? next.commands[outgoingIndex] : undefined
      if (frame.smooth) {
        if (incoming?.type === 'C') {
          setPathHandle(
            next.commands,
            incomingIndex,
            'c2',
            anchor.x,
            anchor.y,
            false,
          )
          changed = true
        }
        if (outgoing?.type === 'C') {
          setPathHandle(
            next.commands,
            outgoingIndex,
            'c1',
            anchor.x,
            anchor.y,
            false,
          )
          changed = true
        }
        return
      }
      if (!ahead || outgoingIndex < 0 || !outgoing) return
      const closed = next.commands[next.commands.length - 1]?.type === 'Z'
      const closingStart =
        frame.index === 0 && closed
          ? pathCommandEnd(next.commands, next.commands.length - 2)
          : null
      const before = previous ?? closingStart
      if (!before) return
      if (incomingIndex >= 0) {
        if (!incoming) return
        if (incoming.type !== 'L' && incoming.type !== 'C') return
      } else if (!closingStart) {
        return
      }
      if (outgoing.type !== 'L' && outgoing.type !== 'C') return
      const dx = ahead.x - before.x
      const dy = ahead.y - before.y
      const length = Math.hypot(dx, dy)
      if (length < 1e-6) return
      const reach =
        Math.min(
          Math.hypot(anchor.x - before.x, anchor.y - before.y),
          Math.hypot(ahead.x - anchor.x, ahead.y - anchor.y),
        ) / 3
      if (reach < 1e-4) return
      const handleIn = {
        x: roundThousand(anchor.x - (dx / length) * reach),
        y: roundThousand(anchor.y - (dy / length) * reach),
      }
      const handleOut = {
        x: roundThousand(anchor.x + (dx / length) * reach),
        y: roundThousand(anchor.y + (dy / length) * reach),
      }
      if (incomingIndex < 0 && closingStart) {
        // The start of a closed path is joined by the implicit closing line.
        // Replace it with a cubic so the vertex can carry a tangent handle.
        const closing = next.commands.pop()
        next.commands.push({
          type: 'C',
          params: [
            closingStart.x + (anchor.x - closingStart.x) / 3,
            closingStart.y + (anchor.y - closingStart.y) / 3,
            handleIn.x,
            handleIn.y,
            anchor.x,
            anchor.y,
          ],
        })
        if (closing) next.commands.push(closing)
      } else if (incoming?.type === 'L') {
        next.commands[incomingIndex] = {
          type: 'C',
          params: [
            before.x + (anchor.x - before.x) / 3,
            before.y + (anchor.y - before.y) / 3,
            handleIn.x,
            handleIn.y,
            anchor.x,
            anchor.y,
          ],
        }
      } else {
        setPathHandle(
          next.commands,
          incomingIndex,
          'c2',
          handleIn.x,
          handleIn.y,
          false,
        )
      }
      if (outgoing.type === 'L') {
        next.commands[outgoingIndex] = {
          type: 'C',
          params: [
            handleOut.x,
            handleOut.y,
            ahead.x - (ahead.x - anchor.x) / 3,
            ahead.y - (ahead.y - anchor.y) / 3,
            ahead.x,
            ahead.y,
          ],
        }
      } else {
        setPathHandle(
          next.commands,
          outgoingIndex,
          'c1',
          handleOut.x,
          handleOut.y,
          false,
        )
      }
      dropRadius(frame.index)
      changed = true
    })
    if (!changed) return
    snapshot()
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
    selectedOpacityValues,
    tool,
    strokeWidth,
    fillColor,
    strokeColor,
    fillOpacity,
    strokeOpacity,
    paint,
    fillEnabled,
    fillVisible,
    strokeEnabled,
    strokeVisible,
    fillActive,
    strokeActive,
    setChannelEnabled,
    setChannelVisible,
    addChannel,
    removeChannel,
    toggleChannelVisible,
    fillChannelAtBaseline,
    strokeChannelAtBaseline,
    resetFillChannel,
    resetStrokeChannel,
    channelFlags,
    selectedPaths,
    selectionFillRule,
    setSelectionFillRule,
    selectionStrokeCap,
    selectionStrokeJoin,
    selectionStrokeDasharray,
    setSelectionStrokeLinecap,
    setSelectionStrokeLinejoin,
    setSelectionStrokeDasharray,
    toggleSelectedPathClosed,
    simplifySelectedPaths,
    centerContent,
    defaultRadii,
    cornerFieldsVisible,
    sizeLinked,
    showGrid,
    showGuides,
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
    fillColorAtBaseline,
    strokeColorAtBaseline,
    fillOpacityAtBaseline,
    strokeOpacityAtBaseline,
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
    setSelectionBox,
    alignSelection,
    distributeSelection,
    raiseSelection,
    lowerSelection,
    bringSelectionToFront,
    sendSelectionToBack,
    rotateSelection,
    flipSelection,
    svgCode,
    codeD,
    canUndo,
    canRedo,
    snapshot,
    beginHistoryHold,
    endHistoryHold,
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
    setElementHidden,
    setElementLocked,
    setSelectionOpacity,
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
    deleteSelectedPoints,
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
    selectedPointsSmooth,
    selectedPointsSmoothMixed,
    selectedPointsSmoothPosition,
    togglePointsSmooth,
    enterVectorEdit,
    exitVectorEdit,
    setVertexPosition,
    baseline,
    captureBaseline,
    resetFillColor,
    resetStrokeColor,
    resetFillOpacity,
    resetStrokeOpacity,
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
