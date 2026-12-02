import type { IconSettings } from '@/types/settings'

export const SETTINGS_STORAGE_KEY = 'forma.settings.v2'

export const SIZE_MIN = 16
export const SIZE_MAX = 72
export const SIZE_STEP = 4

export const STROKE_MIN = 0.5
export const STROKE_MAX = 3
export const STROKE_STEP = 0.25

export const PRESET_COLORS = [
  '#1b1a16',
  '#6f6d66',
  '#2d5bff',
  '#7652c9',
  '#f05a35',
  '#c98918',
  '#3f7a58',
  '#0e8b8b',
  '#d63f70',
] as const

export const DEFAULT_SETTINGS: Readonly<IconSettings> = {
  color: '#1b1a16',
  strokeWidth: 2,
  size: 24,
}

export const clampSize = (value: number) =>
  Math.min(
    SIZE_MAX,
    Math.max(SIZE_MIN, Math.round(value / SIZE_STEP) * SIZE_STEP),
  )

export const clampStroke = (value: number) =>
  Math.min(
    STROKE_MAX,
    Math.max(STROKE_MIN, Math.round(value / STROKE_STEP) * STROKE_STEP),
  )

export const isStrokeOption = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  Math.abs(clampStroke(value) - value) < 0.001

export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
