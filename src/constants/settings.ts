import type { IconSettings } from '@/types/settings'

export const SETTINGS_STORAGE_KEY = 'forma.settings.v2'

export const SIZE_MIN = 16
export const SIZE_MAX = 72
export const SIZE_STEP = 4

export const STROKE_OPTIONS = [1, 1.5, 2, 2.5, 3] as const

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

export const isStrokeOption = (value: unknown): value is number =>
  typeof value === 'number' &&
  STROKE_OPTIONS.some((option) => Math.abs(option - value) < 0.001)

export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
