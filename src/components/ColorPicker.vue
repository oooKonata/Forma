<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UiIcon from '@/components/UiIcon.vue'
import { contrastOn, hexToHsv, hsvToHex, type HsvColor } from '@/utils/color'
import { PRESET_COLORS } from '@/constants/settings'

const props = defineProps<{
  modelValue: string
  anchor: HTMLElement | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  close: []
}>()

/* Matches --sidebar-width so the panel lines up with the column it opens from. */
const PICKER_WIDTH = 256
const PICKER_HEIGHT = 256

/** The home page's check-in colours, pinned inside the picker. */
const PRESET_SWATCHES = PRESET_COLORS.slice(0, 8)
const EDGE = 12

const hsv = ref<HsvColor>(hexToHsv(props.modelValue))
const position = ref({ top: 0, left: 0 })
const dragging = ref<'sv' | 'hue' | null>(null)

const svArea = ref<HTMLElement | null>(null)
const hueRail = ref<HTMLElement | null>(null)

const hex = computed(() => hsvToHex(hsv.value))
const hueColor = computed(() => `hsl(${hsv.value.hue} 100% 50%)`)

const cursorStyle = computed(() => ({
  left: `${hsv.value.saturation}%`,
  top: `${100 - hsv.value.value}%`,
}))

const hueKnobStyle = computed(() => ({
  left: `${(hsv.value.hue / 360) * 100}%`,
  backgroundColor: hueColor.value,
}))

const positionStyle = computed(() => ({
  top: `${position.value.top}px`,
  left: `${position.value.left}px`,
}))

const svStyle = computed(() => ({
  '--hue': `${hsv.value.hue}`,
}))

const clampRatio = (value: number) => Math.min(1, Math.max(0, value))

const placePicker = () => {
  const rect = props.anchor?.getBoundingClientRect()
  if (!rect) return

  const maxLeft = window.innerWidth - PICKER_WIDTH - EDGE
  const left = Math.min(Math.max(EDGE, rect.left), maxLeft)

  const below = rect.bottom + 8
  const fitsBelow = below + PICKER_HEIGHT <= window.innerHeight - EDGE
  const top = fitsBelow
    ? below
    : Math.max(EDGE, rect.top - PICKER_HEIGHT - 8)

  position.value = { top, left }
}

const setFromSaturationValue = (event: PointerEvent) => {
  const area = svArea.value
  if (!area) return

  const rect = area.getBoundingClientRect()
  const ratioX = clampRatio((event.clientX - rect.left) / rect.width)
  const ratioY = clampRatio((event.clientY - rect.top) / rect.height)

  hsv.value = {
    ...hsv.value,
    saturation: ratioX * 100,
    value: (1 - ratioY) * 100,
  }
}

const applyPreset = (value: string) => {
  hsv.value = hexToHsv(value)
}

const isPreset = (value: string): boolean =>
  hex.value.toLowerCase() === value.toLowerCase()

const setFromHue = (event: PointerEvent) => {
  const rail = hueRail.value
  if (!rail) return

  const rect = rail.getBoundingClientRect()
  const ratio = clampRatio((event.clientX - rect.left) / rect.width)
  hsv.value = { ...hsv.value, hue: ratio * 360 }
}

const startDrag = (
  kind: 'sv' | 'hue',
  event: PointerEvent,
  update: (event: PointerEvent) => void,
) => {
  event.preventDefault()
  dragging.value = kind
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  update(event)
}

const moveDrag = (
  kind: 'sv' | 'hue',
  event: PointerEvent,
  update: (event: PointerEvent) => void,
) => {
  if (dragging.value === kind) update(event)
}

const endDrag = () => {
  dragging.value = null
}

const onSvKeydown = (event: KeyboardEvent) => {
  const step = event.shiftKey ? 10 : 1
  const next = { ...hsv.value }
  let handled = true

  switch (event.key) {
    case 'ArrowLeft':
      next.saturation -= step
      break
    case 'ArrowRight':
      next.saturation += step
      break
    case 'ArrowUp':
      next.value += step
      break
    case 'ArrowDown':
      next.value -= step
      break
    default:
      handled = false
  }

  if (!handled) return
  event.preventDefault()
  hsv.value = {
    ...next,
    saturation: Math.min(100, Math.max(0, next.saturation)),
    value: Math.min(100, Math.max(0, next.value)),
  }
}

const onHueKeydown = (event: KeyboardEvent) => {
  const step = event.shiftKey ? 10 : 1
  let next = hsv.value.hue
  let handled = true

  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      next -= step
      break
    case 'ArrowRight':
    case 'ArrowUp':
      next += step
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = 359
      break
    default:
      handled = false
  }

  if (!handled) return
  event.preventDefault()
  hsv.value = { ...hsv.value, hue: (next + 360) % 360 }
}

type EyeDropperInstance = { open: () => Promise<{ sRGBHex: string }> }
type EyeDropperConstructor = new () => EyeDropperInstance

const EyeDropperApi = (
  window as unknown as { EyeDropper?: EyeDropperConstructor }
).EyeDropper

const supportsEyeDropper = Boolean(EyeDropperApi)

const pickFromScreen = async () => {
  if (!EyeDropperApi) return

  try {
    const result = await new EyeDropperApi().open()
    hsv.value = hexToHsv(result.sRGBHex)
  } catch {
    // The user dismissed the eyedropper; nothing to change.
  }
}

watch(
  () => props.modelValue,
  (next) => {
    if (dragging.value) return
    if (next.toLowerCase() !== hex.value.toLowerCase()) {
      hsv.value = hexToHsv(next)
    }
  },
)

watch(hex, (next) => {
  if (next.toLowerCase() !== props.modelValue.toLowerCase()) {
    emit('update:modelValue', next)
  }
})

const handleDocumentPointerDown = (event: PointerEvent) => {
  const target = event.target as Node | null
  if (!target) return
  if (svArea.value?.contains(target) || hueRail.value?.contains(target)) return
  if ((target as HTMLElement).closest?.('.color-picker, .swatch-custom')) return
  emit('close')
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('close')
  }
}

onMounted(() => {
  placePicker()
  document.addEventListener('pointerdown', handleDocumentPointerDown, true)
  document.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', placePicker)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
  document.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('resize', placePicker)
})
</script>

<template>
  <Teleport to="body">
    <div
      class="color-picker"
      role="dialog"
      aria-label="Custom color"
      :style="positionStyle"
    >
      <div
        ref="svArea"
        class="sv-area"
        :style="svStyle"
        role="group"
        aria-label="Saturation and brightness"
        tabindex="0"
        @pointerdown="startDrag('sv', $event, setFromSaturationValue)"
        @pointermove="moveDrag('sv', $event, setFromSaturationValue)"
        @pointerup="endDrag"
        @pointercancel="endDrag"
        @keydown="onSvKeydown"
      >
        <span class="sv-cursor" :style="cursorStyle" aria-hidden="true" />
      </div>

      <div class="preset-row" role="group" aria-label="Preset colors">
        <button
          v-for="preset in PRESET_SWATCHES"
          :key="preset"
          type="button"
          class="preset-swatch"
          :class="{ 'is-active': isPreset(preset) }"
          :style="{ backgroundColor: preset }"
          :title="preset.toUpperCase()"
          :aria-label="`Use color ${preset}`"
          :aria-pressed="isPreset(preset)"
          @click="applyPreset(preset)"
        >
          <UiIcon
            v-if="isPreset(preset)"
            name="Check"
            :size="12"
            :stroke-width="3"
            :color="contrastOn(preset)"
          />
        </button>
      </div>

      <div class="picker-row">
        <button
          v-if="supportsEyeDropper"
          type="button"
          class="eyedropper"
          title="Pick a color from the screen"
          aria-label="Pick a color from the screen"
          @click="pickFromScreen"
        >
          <UiIcon name="Pipette" :size="14" :stroke-width="1.8" />
        </button>

        <div
          ref="hueRail"
          class="hue-rail"
          role="slider"
          tabindex="0"
          aria-label="Hue"
          aria-valuemin="0"
          aria-valuemax="360"
          :aria-valuenow="Math.round(hsv.hue)"
          @pointerdown="startDrag('hue', $event, setFromHue)"
          @pointermove="moveDrag('hue', $event, setFromHue)"
          @pointerup="endDrag"
          @pointercancel="endDrag"
          @keydown="onHueKeydown"
        >
          <span class="hue-knob" :style="hueKnobStyle" aria-hidden="true" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.color-picker {
  position: fixed;
  z-index: 120;
  display: flex;
  flex-direction: column;
  width: var(--sidebar-width);
  padding: 12px;
  gap: 12px;
  border-radius: 12px;
  background: var(--paper-raised);
  box-shadow:
    0 0 0 1px rgba(27, 26, 22, 0.08),
    0 12px 32px rgba(27, 26, 22, 0.16);
}

.sv-area {
  position: relative;
  height: 152px;
  border-radius: 8px;
  background:
    linear-gradient(to top, #000, rgba(0, 0, 0, 0)),
    linear-gradient(to right, #fff, hsl(var(--hue) 100% 50%));
  cursor: crosshair;
  touch-action: none;
}

.sv-area:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.sv-cursor {
  position: absolute;
  width: 12px;
  height: 12px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.2),
    0 1px 4px rgba(0, 0, 0, 0.3);
  pointer-events: none;
  transform: translate(-50%, -50%);
}

.picker-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* The eight home-page colours sit between the gradient and the hue rail. */
.preset-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.preset-swatch {
  display: grid;
  flex: 1 1 0;
  min-width: 0;
  max-width: 22px;
  aspect-ratio: 1;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  outline: none;
  transition:
    transform 120ms ease,
    box-shadow 120ms ease;
}

.preset-swatch:hover {
  transform: scale(1.08);
}

.preset-swatch:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.eyedropper {
  display: grid;
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  transition:
    border-color 140ms ease,
    background-color 140ms ease;
}

.eyedropper:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.hue-rail {
  position: relative;
  flex: 1 1 auto;
  height: 12px;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    #f00 0%,
    #ff0 17%,
    #0f0 33%,
    #0ff 50%,
    #00f 67%,
    #f0f 83%,
    #f00 100%
  );
  cursor: pointer;
  touch-action: none;
}

.hue-rail:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.hue-knob {
  position: absolute;
  top: 50%;
  width: 12px;
  height: 12px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.15),
    0 1px 4px rgba(0, 0, 0, 0.28);
  pointer-events: none;
  transform: translate(-50%, -50%);
}
</style>
