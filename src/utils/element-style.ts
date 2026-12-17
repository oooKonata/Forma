import type {
  ElementStyle,
  StrokeLinecap,
  StrokeLinejoin,
} from '@/types/editor'
import type { IconPaint } from '@/types/icon'

/** Document-level paint inputs; per-element styles override these. */
export interface StyleDefaults {
  paint: IconPaint
  strokeWidth: number
  /** Effective channel state; absent derives from paint (legacy callers). */
  fillActive?: boolean
  strokeActive?: boolean
  /** Document-level channel opacities; per-element styles may override them. */
  fillOpacity?: number
  strokeOpacity?: number
}

export interface ResolvedElementStyle {
  fill: string
  stroke: string
  strokeWidth: number
  strokeLinecap: StrokeLinecap
  strokeLinejoin: StrokeLinejoin
  opacity: number
  strokeOpacity: number
  fillOpacity: number
  strokeDasharray: string
}

const CAPS: readonly StrokeLinecap[] = ['butt', 'round', 'square']
const JOINS: readonly StrokeLinejoin[] = ['miter', 'round', 'bevel']

export const LINE_CAPS: readonly string[] = CAPS
export const LINE_JOINS: readonly string[] = JOINS

/** The style an element has when it carries no overrides of its own. */
export function channelActive(defaults: StyleDefaults): { fill: boolean; stroke: boolean } {
  return {
    fill: defaults.fillActive ?? defaults.paint === 'fill',
    stroke: defaults.strokeActive ?? defaults.paint !== 'fill',
  }
}

export function defaultElementStyle(defaults: StyleDefaults): ResolvedElementStyle {
  const active = channelActive(defaults)
  return {
    fill: active.fill ? 'currentColor' : 'none',
    stroke: active.stroke ? 'currentColor' : 'none',
    strokeWidth: defaults.strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    opacity: 1,
    strokeOpacity: defaults.strokeOpacity ?? 1,
    fillOpacity: defaults.fillOpacity ?? 1,
    strokeDasharray: '',
  }
}

export function resolveElementStyle(
  style: ElementStyle | undefined,
  defaults: StyleDefaults,
): ResolvedElementStyle {
  const base = defaultElementStyle(defaults)
  if (!style) return base
  const active = channelActive(defaults)
  return {
    // A disabled/hidden channel paints nothing, even where an element overrode it.
    fill: active.fill ? (style.fill ?? base.fill) : 'none',
    stroke: active.stroke ? (style.stroke ?? base.stroke) : 'none',
    strokeWidth: active.stroke ? (style.strokeWidth ?? base.strokeWidth) : base.strokeWidth,
    strokeLinecap: active.stroke ? (style.strokeLinecap ?? base.strokeLinecap) : base.strokeLinecap,
    strokeLinejoin: active.stroke ? (style.strokeLinejoin ?? base.strokeLinejoin) : base.strokeLinejoin,
    opacity: style.opacity ?? base.opacity,
    strokeOpacity: active.stroke ? (style.strokeOpacity ?? base.strokeOpacity) : base.strokeOpacity,
    fillOpacity: active.fill ? (style.fillOpacity ?? base.fillOpacity) : base.fillOpacity,
    strokeDasharray: active.stroke ? normalizeDasharray(style.strokeDasharray) : '',
  }
}

/** Reads the SVG presentation attributes that describe an element's overrides. */
export function readElementStyle(
  attrs: Record<string, string | number | undefined>,
): ElementStyle | undefined {
  const style: ElementStyle = {}

  const fill = attrs.fill
  if (typeof fill === 'string' && fill.trim()) style.fill = fill.trim()
  const stroke = attrs.stroke
  if (typeof stroke === 'string' && stroke.trim()) style.stroke = stroke.trim()

  const width = attrs['stroke-width']
  if (width !== undefined && width !== null && width !== '') {
    const parsed = Number.parseFloat(String(width))
    if (Number.isFinite(parsed) && parsed > 0) style.strokeWidth = parsed
  }

  const dash = attrs['stroke-dasharray']
  if (typeof dash === 'string') {
    const normalized = normalizeDasharray(dash)
    if (normalized) style.strokeDasharray = normalized
  }

  const cap = attrs['stroke-linecap']
  if (typeof cap === 'string' && (CAPS as readonly string[]).includes(cap)) {
    style.strokeLinecap = cap as StrokeLinecap
  }
  const join = attrs['stroke-linejoin']
  if (typeof join === 'string' && (JOINS as readonly string[]).includes(join)) {
    style.strokeLinejoin = join as StrokeLinejoin
  }

  const opacity = attrs.opacity
  if (opacity !== undefined && opacity !== null && opacity !== '') {
    const parsed = Number.parseFloat(String(opacity))
    if (Number.isFinite(parsed) && parsed >= 0 && parsed < 1) style.opacity = parsed
  }

  for (const [attr, key] of [
    ['stroke-opacity', 'strokeOpacity'],
    ['fill-opacity', 'fillOpacity'],
  ] as const) {
    const raw = attrs[attr]
    if (raw === undefined || raw === null || raw === '') continue
    const parsed = Number.parseFloat(String(raw))
    if (Number.isFinite(parsed) && parsed >= 0 && parsed < 1) style[key] = parsed
  }

  return Object.keys(style).length ? style : undefined
}

/** Node attributes for a stored override style (no diffing against defaults). */
export function styleToAttrs(
  style: ElementStyle | undefined,
): Record<string, string> {
  const attrs: Record<string, string> = {}
  if (!style) return attrs
  if (style.fill !== undefined) attrs.fill = style.fill
  if (style.stroke !== undefined) attrs.stroke = style.stroke
  if (style.strokeWidth !== undefined) {
    attrs['stroke-width'] = formatStyleNumber(style.strokeWidth)
  }
  if (style.strokeLinecap !== undefined) {
    attrs['stroke-linecap'] = style.strokeLinecap
  }
  if (style.strokeLinejoin !== undefined) {
    attrs['stroke-linejoin'] = style.strokeLinejoin
  }
  const dash = normalizeDasharray(style.strokeDasharray)
  if (dash) attrs['stroke-dasharray'] = dash
  if (style.opacity !== undefined) attrs.opacity = formatStyleNumber(style.opacity)
  if (style.strokeOpacity !== undefined) {
    attrs['stroke-opacity'] = formatStyleNumber(style.strokeOpacity)
  }
  if (style.fillOpacity !== undefined) {
    attrs['fill-opacity'] = formatStyleNumber(style.fillOpacity)
  }
  return attrs
}

export function hasStyle(style: ElementStyle | undefined): boolean {
  return !!style && Object.values(style).some((value) => value !== undefined)
}

/** True when the element paints a fill, which widens its click target. */
export function styleHasFill(
  style: ElementStyle | undefined,
  defaults: StyleDefaults,
): boolean {
  if (!channelActive(defaults).fill) return false
  const fill = style?.fill ?? defaultElementStyle(defaults).fill
  return fill !== 'none' && fill !== 'transparent'
}

/**
 * SVG attributes that carry an element's overrides, or empty when the element
 * simply inherits the document defaults. Only differing fields are written so
 * a plain Lucide icon keeps clean child markup.
 */
export function styleAttributes(
  style: ElementStyle | undefined,
  defaults: StyleDefaults,
): Record<string, string> {
  if (!style) return {}
  const base = defaultElementStyle(defaults)
  const active = channelActive(defaults)
  const attrs: Record<string, string> = {}

  if (active.fill && style.fill !== undefined && style.fill !== base.fill) {
    attrs.fill = style.fill
  }
  if (active.stroke && style.stroke !== undefined && style.stroke !== base.stroke) {
    attrs.stroke = style.stroke
  }
  if (
    active.stroke &&
    style.strokeWidth !== undefined &&
    Math.abs(style.strokeWidth - base.strokeWidth) > 0.0001
  ) {
    attrs['stroke-width'] = formatStyleNumber(style.strokeWidth)
  }
  if (
    active.stroke &&
    style.strokeLinecap !== undefined &&
    style.strokeLinecap !== base.strokeLinecap
  ) {
    attrs['stroke-linecap'] = style.strokeLinecap
  }
  if (
    active.stroke &&
    style.strokeLinejoin !== undefined &&
    style.strokeLinejoin !== base.strokeLinejoin
  ) {
    attrs['stroke-linejoin'] = style.strokeLinejoin
  }
  const dash = normalizeDasharray(style.strokeDasharray)
  if (active.stroke && dash) attrs['stroke-dasharray'] = dash
  if (style.opacity !== undefined && Math.abs(style.opacity - 1) > 0.0001) {
    attrs.opacity = formatStyleNumber(style.opacity)
  }
  if (
    active.stroke &&
    style.strokeOpacity !== undefined &&
    Math.abs(style.strokeOpacity - base.strokeOpacity) > 0.0001
  ) {
    attrs['stroke-opacity'] = formatStyleNumber(style.strokeOpacity)
  }
  if (
    active.fill &&
    style.fillOpacity !== undefined &&
    Math.abs(style.fillOpacity - base.fillOpacity) > 0.0001
  ) {
    attrs['fill-opacity'] = formatStyleNumber(style.fillOpacity)
  }

  return attrs
}

/** Replaces `currentColor` tokens with the concrete export colour. */
export function substituteCurrentColor(value: string, color: string): string {
  if (!value || color === 'currentColor') return value
  return value.replace(/currentcolor/gi, color)
}

export function formatStyleNumber(value: number): string {
  const rounded = Math.round(value * 1000) / 1000
  const text = String(Object.is(rounded, -0) ? 0 : rounded)
  return text
}

/** Clamps and normalizes an imported stroke width to a usable positive value. */
export function normalizeStrokeWidth(value: number | undefined): number | undefined {
  if (value === undefined || !Number.isFinite(value)) return undefined
  return value > 0 ? value : undefined
}

/** Keeps only the fields that differ from the document defaults. */
export function diffElementStyle(
  style: ElementStyle | undefined,
  defaults: StyleDefaults,
): ElementStyle | undefined {
  if (!style) return undefined
  const base = defaultElementStyle(defaults)
  const active = channelActive(defaults)
  const next: ElementStyle = {}
  if (active.fill && style.fill !== undefined && style.fill !== base.fill) next.fill = style.fill
  if (active.stroke && style.stroke !== undefined && style.stroke !== base.stroke) next.stroke = style.stroke
  if (
    active.stroke &&
    style.strokeWidth !== undefined &&
    Math.abs(style.strokeWidth - base.strokeWidth) > 0.0001
  ) {
    next.strokeWidth = style.strokeWidth
  }
  if (active.stroke && style.strokeLinecap !== undefined && style.strokeLinecap !== base.strokeLinecap) {
    next.strokeLinecap = style.strokeLinecap
  }
  if (active.stroke && style.strokeLinejoin !== undefined && style.strokeLinejoin !== base.strokeLinejoin) {
    next.strokeLinejoin = style.strokeLinejoin
  }
  const dash = normalizeDasharray(style.strokeDasharray)
  if (active.stroke && dash) next.strokeDasharray = dash
  if (style.opacity !== undefined && Math.abs(style.opacity - 1) > 0.0001) {
    next.opacity = style.opacity
  }
  if (
    active.stroke &&
    style.strokeOpacity !== undefined &&
    Math.abs(style.strokeOpacity - base.strokeOpacity) > 0.0001
  ) {
    next.strokeOpacity = style.strokeOpacity
  }
  if (
    active.fill &&
    style.fillOpacity !== undefined &&
    Math.abs(style.fillOpacity - base.fillOpacity) > 0.0001
  ) {
    next.fillOpacity = style.fillOpacity
  }
  return Object.keys(next).length ? next : undefined
}

/** Normalizes an SVG stroke-dasharray ("4,2" → "4 2"), or '' when invalid. */
export function normalizeDasharray(value: string | undefined): string {
  if (!value) return ''
  const trimmed = value.trim().toLowerCase()
  if (!trimmed || trimmed === 'none') return ''
  const parts = trimmed.split(/[\s,]+/).filter(Boolean)
  if (!parts.length || parts.length > 12) return ''
  const numbers: number[] = []
  for (const part of parts) {
    const parsed = Number.parseFloat(part)
    if (!Number.isFinite(parsed) || parsed < 0) return ''
    numbers.push(Math.round(parsed * 1000) / 1000)
  }
  return numbers.every((number) => number === 0) ? '' : numbers.join(' ')
}

/** Style defaults derived from the values an icon paints with. */
export function defaultsFromPaint(
  paint: IconPaint,
  strokeWidth: number,
): StyleDefaults {
  return { paint, strokeWidth }
}
