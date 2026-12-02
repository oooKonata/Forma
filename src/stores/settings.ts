import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  DEFAULT_SETTINGS,
  PRESET_COLORS,
  SETTINGS_STORAGE_KEY,
  SIZE_MAX,
  SIZE_MIN,
  SIZE_STEP,
  STROKE_MAX,
  STROKE_MIN,
  clampSize,
  clampStroke,
  isHexColor,
  isStrokeOption,
} from '@/constants/settings'
import type { IconSettings } from '@/types/settings'

const loadSettings = (): IconSettings => {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }

    const stored = JSON.parse(raw) as Partial<IconSettings>

    return {
      color: isHexColor(stored.color)
        ? stored.color.toLowerCase()
        : DEFAULT_SETTINGS.color,
      strokeWidth: isStrokeOption(stored.strokeWidth)
        ? stored.strokeWidth
        : DEFAULT_SETTINGS.strokeWidth,
      size:
        typeof stored.size === 'number' && Number.isFinite(stored.size)
          ? clampSize(stored.size)
          : DEFAULT_SETTINGS.size,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const initial = loadSettings()

  const color = ref(initial.color)
  const strokeWidth = ref(initial.strokeWidth)
  const size = ref(initial.size)

  const isDefault = computed(
    () =>
      color.value === DEFAULT_SETTINGS.color &&
      strokeWidth.value === DEFAULT_SETTINGS.strokeWidth &&
      size.value === DEFAULT_SETTINGS.size,
  )

  const isCustomColor = computed(
    () => !PRESET_COLORS.some((preset) => preset === color.value),
  )

  const sizeProgress = computed(
    () => ((size.value - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100,
  )

  const strokeProgress = computed(
    () => ((strokeWidth.value - STROKE_MIN) / (STROKE_MAX - STROKE_MIN)) * 100,
  )

  const setColor = (nextColor: string) => {
    if (isHexColor(nextColor)) color.value = nextColor.toLowerCase()
  }

  const setStrokeWidth = (nextWidth: number) => {
    if (isStrokeOption(nextWidth)) strokeWidth.value = clampStroke(nextWidth)
  }

  const setSize = (nextSize: number) => {
    size.value = clampSize(nextSize)
  }

  const increaseSize = () => setSize(size.value + SIZE_STEP)
  const decreaseSize = () => setSize(size.value - SIZE_STEP)

  const reset = () => {
    color.value = DEFAULT_SETTINGS.color
    strokeWidth.value = DEFAULT_SETTINGS.strokeWidth
    size.value = DEFAULT_SETTINGS.size
  }

  watch([color, strokeWidth, size], () => {
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify({
          color: color.value,
          strokeWidth: strokeWidth.value,
          size: size.value,
        }),
      )
    } catch {
      // Storage can be unavailable in private browsing contexts.
    }
  })

  return {
    color,
    strokeWidth,
    size,
    isDefault,
    isCustomColor,
    sizeProgress,
    strokeProgress,
    setColor,
    setStrokeWidth,
    setSize,
    increaseSize,
    decreaseSize,
    reset,
  }
})
