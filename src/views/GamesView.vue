<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CubeStage from '@/components/rubik/CubeStage.vue'
import { steps, TOTAL_STEPS } from '@/components/rubik/steps'
import UiIcon from '@/components/UiIcon.vue'

const STEP_MS = 7000

const currentIndex = ref(0)
const playing = ref(false)
const elapsed = ref(0)
const reducedMotion = ref(
  window.matchMedia('(prefers-reduced-motion: reduce)').matches,
)

const currentStep = computed(() => steps[currentIndex.value])
const progress = computed(() => Math.min(100, (elapsed.value / STEP_MS) * 100))
const progressRounded = computed(() => Math.round(progress.value))

const pad = (value: number): string => String(value).padStart(2, '0')

const counterLabel = computed(
  () => `${pad(currentStep.value.id)} / ${pad(TOTAL_STEPS)}`,
)

let frame = 0
let lastTime = 0

const stopPlayback = (): void => {
  playing.value = false
  if (frame) window.cancelAnimationFrame(frame)
  frame = 0
  lastTime = 0
}

const tick = (time: number): void => {
  if (!playing.value) return
  if (!lastTime) lastTime = time
  const delta = Math.min(time - lastTime, 1000)
  lastTime = time
  elapsed.value = Math.min(STEP_MS, elapsed.value + delta)

  if (elapsed.value >= STEP_MS) {
    if (currentIndex.value < TOTAL_STEPS - 1) {
      currentIndex.value += 1
      elapsed.value = 0
    } else {
      playing.value = false
      frame = 0
      return
    }
  }

  frame = window.requestAnimationFrame(tick)
}

const startPlayback = (): void => {
  if (playing.value) return
  if (currentIndex.value === TOTAL_STEPS - 1 && elapsed.value >= STEP_MS) {
    currentIndex.value = 0
    elapsed.value = 0
  }
  playing.value = true
  lastTime = 0
  frame = window.requestAnimationFrame(tick)
}

const togglePlayback = (): void => {
  if (playing.value) stopPlayback()
  else startPlayback()
}

const goStep = (offset: number): void => {
  const target = currentIndex.value + offset
  if (target < 0 || target >= TOTAL_STEPS) return
  stopPlayback()
  currentIndex.value = target
  elapsed.value = 0
}

const selectStep = (index: number): void => {
  if (index < 0 || index >= TOTAL_STEPS) return
  stopPlayback()
  currentIndex.value = index
  elapsed.value = 0
}

const reset = (): void => {
  stopPlayback()
  currentIndex.value = 0
  elapsed.value = 0
}

const isTextField = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  )
}

const onKeydown = (event: KeyboardEvent): void => {
  if (isTextField(event.target)) return
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    goStep(-1)
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    goStep(1)
  } else if (event.key === ' ' || event.key === 'Spacebar') {
    event.preventDefault()
    togglePlayback()
  }
}

let motionQuery: MediaQueryList | null = null

const syncMotion = (): void => {
  if (motionQuery) reducedMotion.value = motionQuery.matches
}

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  syncMotion()
  motionQuery.addEventListener('change', syncMotion)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  stopPlayback()
  motionQuery?.removeEventListener('change', syncMotion)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="games-page">
    <header class="games-head">
      <p class="games-eyebrow">Games</p>
      <h1 class="games-title">还原三阶魔方</h1>
      <p class="games-sub">
        大约十分钟，不用背复杂记号。跟着八个步骤，用几个短公式按层把魔方转回来。
      </p>
    </header>

    <div class="games-layout">
      <nav class="step-rail" aria-label="还原步骤">
        <button
          v-for="(step, index) in steps"
          :key="step.id"
          type="button"
          class="rail-item"
          :class="{ 'is-active': index === currentIndex }"
          :aria-current="index === currentIndex ? 'step' : undefined"
          @click="selectStep(index)"
        >
          <span class="rail-index">{{ pad(step.id) }}</span>
          <span class="rail-title">{{ step.title }}</span>
        </button>
      </nav>

      <section class="stage-card" aria-label="魔方演示">
        <CubeStage
          :state="currentStep.state"
          :highlight="currentStep.highlight"
          :reduced-motion="reducedMotion"
        />

        <p class="drag-hint">拖动魔方旋转视角 · 空格播放或暂停</p>

        <div class="playback">
          <div class="controls">
            <button
              type="button"
              class="control"
              :disabled="currentIndex === 0"
              @click="goStep(-1)"
            >
              <UiIcon name="ChevronLeft" :size="16" />
              <span>上一步</span>
            </button>

            <button
              type="button"
              class="control control--play"
              @click="togglePlayback"
            >
              <UiIcon :name="playing ? 'Pause' : 'Play'" :size="16" />
              <span>{{ playing ? '暂停' : '播放' }}</span>
            </button>

            <button
              type="button"
              class="control"
              :disabled="currentIndex === TOTAL_STEPS - 1"
              @click="goStep(1)"
            >
              <span>下一步</span>
              <UiIcon name="ChevronRight" :size="16" />
            </button>

            <button
              type="button"
              class="control control--icon"
              aria-label="回到第一步"
              title="回到第一步"
              @click="reset"
            >
              <UiIcon name="RotateCcw" :size="16" />
            </button>
          </div>

          <div class="progress-row">
            <div
              class="progress"
              role="progressbar"
              aria-label="当前步骤进度"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="progressRounded"
            >
              <span :style="{ width: `${progress}%` }" />
            </div>
            <span class="step-counter">{{ counterLabel }}</span>
          </div>
        </div>
      </section>

      <aside class="step-panel" aria-label="当前步骤说明">
        <div class="panel-meta">
          <span class="panel-counter">{{ counterLabel }}</span>
          <span class="panel-time">约 7 秒 / 步</span>
        </div>
        <h2 class="panel-title">{{ currentStep.title }}</h2>
        <p class="panel-summary">{{ currentStep.summary }}</p>

        <div class="panel-block">
          <p class="block-label">
            {{ currentStep.algorithm.length ? '算法' : '记号' }}
          </p>
          <div v-if="currentStep.algorithm.length" class="algorithm-list">
            <code v-for="line in currentStep.algorithm" :key="line">{{ line }}</code>
          </div>
          <p v-if="currentStep.algorithmHint" class="algorithm-hint">
            {{ currentStep.algorithmHint }}
          </p>
        </div>

        <div class="panel-block">
          <p class="block-label">提示</p>
          <ul class="tips">
            <li v-for="tip in currentStep.tips" :key="tip">{{ tip }}</li>
          </ul>
        </div>
      </aside>

      <div class="step-dots" aria-label="步骤导航">
        <button
          v-for="(step, index) in steps"
          :key="step.id"
          type="button"
          class="dot"
          :class="{ 'is-active': index === currentIndex }"
          :aria-current="index === currentIndex ? 'step' : undefined"
          @click="selectStep(index)"
        >
          {{ pad(step.id) }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.games-page {
  --text-18: 18px;
  --text-24: 24px;
  display: flex;
  flex-direction: column;
  gap: 32px;
  width: 100%;
  padding: 32px 0 24px;
}

@media (max-width: 1399px) {
  /* The shell keeps a fixed 1416px canvas; keep this page inside narrow
     desktop windows so the right-hand panel is never cut off. */
  .games-page {
    width: min(100%, calc(100vw - 48px));
  }
}

.games-head {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.games-eyebrow {
  margin: 0;
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-weight: 500;
  letter-spacing: 0.16em;
  line-height: 1;
  text-transform: uppercase;
}

.games-title {
  margin: 0;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-24);
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1.2;
}

.games-sub {
  max-width: 620px;
  margin: 0;
  color: var(--muted);
  font-size: var(--text-body);
  line-height: 1.6;
}

.games-layout {
  display: grid;
  grid-template-columns: 210px minmax(0, 1fr) 340px;
  gap: 24px;
  align-items: start;
  min-width: 0;
}

.step-rail {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--line);
}

.rail-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 32px;
  margin: 0;
  padding: 0 8px 0 12px;
  border: 0;
  border-bottom: 1px solid var(--line);
  border-radius: 0;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 450;
  line-height: 1;
  text-align: left;
  cursor: pointer;
}

.rail-item::before {
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: 0;
  width: 2px;
  background: var(--accent);
  content: '';
  opacity: 0;
}

.rail-item:hover {
  background: var(--hover-fill);
}

.rail-item.is-active {
  color: var(--accent);
  font-weight: 500;
}

.rail-item.is-active::before {
  opacity: 1;
}

.rail-index {
  flex: none;
  color: inherit;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  letter-spacing: 0.04em;
  opacity: 0.75;
}

.rail-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stage-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 16px 16px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.drag-hint {
  margin: -4px 0 8px;
  color: var(--muted);
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  line-height: 1.4;
  text-align: center;
}

.playback {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.control {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
}

.control:hover:not(:disabled) {
  background: var(--hover-fill);
}

.control:disabled {
  cursor: default;
  opacity: 0.35;
}

.control--play {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.control--play:hover:not(:disabled) {
  background: var(--accent-press);
}

.control--icon {
  width: 36px;
  margin-left: auto;
  padding: 0;
}

.progress-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.progress {
  flex: 1 1 auto;
  min-width: 0;
  height: 2px;
  overflow: hidden;
  background: var(--line);
  border-radius: 999px;
}

.progress span {
  display: block;
  height: 100%;
  background: var(--accent);
}

.step-counter {
  flex: none;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  line-height: 1;
}

.step-panel {
  min-width: 0;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.panel-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.panel-counter {
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  line-height: 1;
}

.panel-time {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  letter-spacing: 0.02em;
  line-height: 1;
}

.panel-title {
  margin: 8px 0 0;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-18);
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1.3;
}

.panel-summary {
  margin: 8px 0 0;
  color: var(--ink);
  font-size: var(--text-body);
  line-height: 1.6;
}

.panel-block {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

.block-label {
  margin: 0 0 8px;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-weight: 500;
  letter-spacing: 0.12em;
  line-height: 1;
  text-transform: uppercase;
}

.algorithm-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.algorithm-list code {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--paper-raised);
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: var(--text-small);
  letter-spacing: 0.02em;
  line-height: 1.4;
}

.algorithm-hint {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}

.tips {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tips li {
  padding: 8px 0;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}

.tips li:first-child {
  padding-top: 0;
  border-top: 0;
}

.tips li:last-child {
  padding-bottom: 0;
}

.step-dots {
  display: none;
}

@media (max-width: 1180px) {
  .games-layout {
    grid-template-columns: 172px minmax(0, 1fr) 300px;
    gap: 16px;
  }

  .rail-item {
    padding: 0 6px 0 10px;
    gap: 8px;
  }
}

@media (max-width: 1000px) {
  .games-layout {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .step-rail {
    display: none;
  }

  .stage-card,
  .step-panel {
    width: 100%;
  }

  .step-dots {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    order: 3;
    margin-top: 4px;
  }

  .dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--paper-card);
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: var(--text-caption);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    cursor: pointer;
  }

  .dot:hover {
    background: var(--hover-fill);
  }

  .dot.is-active {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--cream);
  }
}
@media (max-width: 640px) {
  .controls {
    gap: 6px;
  }

  .control {
    padding: 0 10px;
  }

  .control--icon {
    margin-left: 0;
  }
}
</style>


