<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { FACE_DIRS, stickerKey } from './cube'
import type { Color, Cubie, CubeState, FaceDir } from './cube'

const props = withDefaults(
  defineProps<{
    state: CubeState
    highlight: readonly string[]
    reducedMotion?: boolean
  }>(),
  { reducedMotion: false },
)

const UNIT = 280 / 3

const STICKER_COLOURS: Record<Color, string> = {
  white: 'rgba(233, 229, 220, .85)',
  yellow: 'rgba(243, 209, 92, .85)',
  red: 'rgba(217, 115, 95, .85)',
  orange: 'rgba(224, 153, 106, .85)',
  blue: 'rgba(127, 157, 196, .85)',
  green: 'rgba(143, 181, 154, .85)',
}

interface FaceView {
  readonly key: string
  readonly dir: FaceDir
  readonly colour: string | null
  readonly highlighted: boolean
}

interface CubieView {
  readonly key: number
  readonly transform: string
  readonly faces: readonly FaceView[]
}

const highlighted = computed(() => new Set(props.highlight))

const cubies = computed<CubieView[]>(() =>
  props.state.map((cubie: Cubie) => ({
    key: cubie.id,
    transform: `translate3d(${cubie.pos.x * UNIT}px, ${-cubie.pos.y * UNIT}px, ${cubie.pos.z * UNIT}px)`,
    faces: FACE_DIRS.map((dir) => {
      const key = stickerKey(cubie, dir)
      const colour = cubie.colors[dir]
      return {
        key,
        dir,
        colour: colour ? STICKER_COLOURS[colour] : null,
        highlighted: highlighted.value.has(key),
      }
    }),
  })),
)

const rotationX = ref(-24)
const rotationY = ref(-32)
const dragging = ref(false)
const settling = ref(false)

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const cubeStyle = computed(() => ({
  transform: `rotateX(${rotationX.value}deg) rotateY(${rotationY.value}deg)`,
}))

const dragStart = { x: 0, y: 0, rotationX: 0, rotationY: 0 }
let activePointer = -1

const onPointerDown = (event: PointerEvent): void => {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  dragging.value = true
  activePointer = event.pointerId
  dragStart.x = event.clientX
  dragStart.y = event.clientY
  dragStart.rotationX = rotationX.value
  dragStart.rotationY = rotationY.value
  const target = event.currentTarget
  if (target instanceof HTMLElement) target.setPointerCapture(event.pointerId)
}

const onPointerMove = (event: PointerEvent): void => {
  if (!dragging.value || event.pointerId !== activePointer) return
  rotationY.value = dragStart.rotationY + (event.clientX - dragStart.x) * 0.45
  rotationX.value = clamp(
    dragStart.rotationX - (event.clientY - dragStart.y) * 0.45,
    -180,
    180,
  )
}

const stopDrag = (event: PointerEvent): void => {
  if (event.pointerId !== activePointer) return
  const target = event.currentTarget
  if (target instanceof HTMLElement && target.hasPointerCapture(event.pointerId)) {
    target.releasePointerCapture(event.pointerId)
  }
  dragging.value = false
  activePointer = -1
  idleAfter = performance.now() + 1800
}

let frame = 0
let lastFrame = 0
let idleAfter = 0

const spin = (time: number): void => {
  if (!lastFrame) lastFrame = time
  const delta = Math.min(time - lastFrame, 64)
  lastFrame = time
  if (
    !props.reducedMotion &&
    !dragging.value &&
    time > idleAfter &&
    document.visibilityState === 'visible'
  ) {
    rotationY.value = (rotationY.value + delta * 0.03) % 360
  }
  frame = window.requestAnimationFrame(spin)
}

let settleTimer = 0

watch(
  () => props.state,
  () => {
    if (props.reducedMotion) return
    settling.value = true
    window.clearTimeout(settleTimer)
    settleTimer = window.setTimeout(() => {
      settling.value = false
    }, 140)
  },
)

onMounted(() => {
  idleAfter = performance.now() + 2400
  frame = window.requestAnimationFrame(spin)
})

onBeforeUnmount(() => {
  window.cancelAnimationFrame(frame)
  window.clearTimeout(settleTimer)
})
</script>

<template>
  <div
    class="cube-scene"
    role="img"
    aria-label="可拖拽旋转的三阶魔方"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="stopDrag"
    @pointercancel="stopDrag"
  >
    <div class="cube-scale" :class="{ 'is-settling': settling }">
      <div class="cube" :style="cubeStyle">
        <div
          v-for="cubie in cubies"
          :key="cubie.key"
          class="cubie"
          :style="{ transform: cubie.transform }"
        >
          <span
            v-for="face in cubie.faces"
            :key="face.key"
            class="cubie-face"
            :class="[
              `face--${face.dir}`,
              { 'has-sticker': face.colour, 'is-highlight': face.highlighted },
            ]"
            :style="face.colour ? { background: face.colour } : undefined"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cube-scene {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 440px;
  perspective: 1100px;
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.cube-scene:active {
  cursor: grabbing;
}

.cube-scale {
  transform: scale(0.92);
  transition: transform 160ms ease;
  will-change: transform;
}

.cube-scale.is-settling {
  transform: scale(0.9);
}

.cube {
  --unit: calc(280px / 3);
  --half: calc(280px / 6);
  position: relative;
  width: 280px;
  height: 280px;
  transform-style: preserve-3d;
}

.cubie {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--unit);
  height: var(--unit);
  margin-top: calc(var(--unit) / -2);
  margin-left: calc(var(--unit) / -2);
  transform-style: preserve-3d;
}

.cubie-face {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  border: 1px solid rgba(27, 26, 22, 0.22);
  background: transparent;
  backface-visibility: hidden;
}

.cubie-face.is-highlight {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}

.face--px {
  transform: rotateY(90deg) translateZ(var(--half));
}

.face--nx {
  transform: rotateY(-90deg) translateZ(var(--half));
}

.face--py {
  transform: rotateX(-90deg) translateZ(var(--half));
}

.face--ny {
  transform: rotateX(90deg) translateZ(var(--half));
}

.face--pz {
  transform: translateZ(var(--half));
}

.face--nz {
  transform: rotateY(180deg) translateZ(var(--half));
}

@media (prefers-reduced-motion: reduce) {
  .cube-scale {
    transition: none;
  }
}

@media (max-width: 1180px) {
  .cube-scene {
    height: 400px;
  }

  .cube-scale {
    transform: scale(0.86);
  }

  .cube-scale.is-settling {
    transform: scale(0.84);
  }
}
</style>

