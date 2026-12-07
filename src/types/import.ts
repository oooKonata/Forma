import type { IconNode } from 'lucide'
import type { CustomIconSource, IconPaint } from '@/types/icon'

export type ImportWarningCode =
  | 'ignored-element'
  | 'gradient'
  | 'clip'
  | 'mask'
  | 'image'
  | 'mixed-paint'
  | 'nested-viewbox'
  | 'empty-fill'

export type ImportWarning = {
  code: ImportWarningCode
  message: string
}

export type ImportDraft = {
  nodes: IconNode
  paint: IconPaint
  /** File stem when one exists, otherwise a neutral fallback. */
  suggestedName: string
  warnings: ImportWarning[]
  source: CustomIconSource
}

export type ImportResult =
  | { ok: true; draft: ImportDraft }
  | { ok: false; error: string }
