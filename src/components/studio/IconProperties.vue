<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import ColorPicker from '@/components/ColorPicker.vue'
import UiIcon from '@/components/UiIcon.vue'
import {
  PRESET_COLORS,
  STROKE_MAX,
  STROKE_MIN,
  STROKE_STEP,
} from '@/constants/settings'
import { useStudioStore } from '@/stores/studio'
import { contrastOn } from '@/utils/color'

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const editor = useStudioStore()
const {
  color,
  cornerRadius,
  paint,
  radiusEditable,
  radiusLimit,
  strokeWidth,
} = storeToRefs(editor)

const colorGrid = ref<HTMLElement | null>(null)
const pickerOpen = ref(false)

const isCustomColor = computed(
  () => !(PRESET_COLORS as readonly string[]).includes(color.value),
)

const togglePicker = () => {
  pickerOpen.value = !pickerOpen.value
}

const display = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '')

const setPaint = (next: 'stroke' | 'fill') => {
  editor.paint = next
}

const onColor = (value: string) => {
  if (/^#[0-9a-f]{6}$/i.test(value)) editor.color = value
}

const onHex = (event: Event) => {
  const raw = (event.target as HTMLInputElement).value.trim()
  const value = raw.startsWith('#') ? raw : `#${raw}`
  if (/^#[0-9a-f]{6}$/i.test(value)) editor.color = value.toLowerCase()
  else (event.target as HTMLInputElement).value = editor.color.toUpperCase()
}

const onWidth = (event: Event) => {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  editor.strokeWidth = Math.min(12, Math.max(0.5, value))
}

const onRadius = (event: Event) => {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) editor.setCornerRadius(value)
}
</script>

<template>
  <section v-if="compact" class="icon-properties is-compact" aria-label="Icon style">
    <div class="prop-group">
      <div class="group-head">
        <span>Color</span>
        <span class="compact-value">{{ color.toUpperCase() }}</span>
      </div>
      <div ref="colorGrid" class="compact-colors" role="group" aria-label="Icon color">
        <button
          v-for="preset in PRESET_COLORS"
          :key="preset"
          type="button"
          class="compact-swatch"
          :class="{ 'is-active': color === preset }"
          :title="preset"
          :aria-label="`Use color ${preset}`"
          :aria-pressed="color === preset"
          @click="editor.color = preset"
        >
          <span :style="{ background: preset }">
            <UiIcon
              v-if="color === preset"
              name="Check"
              :size="12"
              :stroke-width="2.6"
              :color="contrastOn(preset)"
            />
          </span>
        </button>
        <button
          type="button"
          class="compact-swatch is-custom"
          :class="{ 'is-active': isCustomColor, 'is-open': pickerOpen }"
          title="Custom color"
          aria-label="Choose a custom color"
          :aria-expanded="pickerOpen"
          @click="togglePicker"
        >
          <span
            :class="{ 'is-gradient': !isCustomColor }"
            :style="isCustomColor ? { background: color } : undefined"
          >
            <UiIcon
              v-if="isCustomColor"
              name="Check"
              :size="12"
              :stroke-width="2.6"
              :color="contrastOn(color)"
            />
            <UiIcon v-else name="Plus" :size="12" :stroke-width="2.4" color="#fffdf7" />
          </span>
        </button>
      </div>
      <ColorPicker
        v-if="pickerOpen"
        :model-value="color"
        :anchor="colorGrid"
        @update:model-value="editor.color = $event"
        @close="pickerOpen = false"
      />
    </div>

    <div v-if="paint === 'stroke'" class="prop-group">
      <div class="group-head">
        <label class="compact-label" for="edit-stroke-range">Stroke width</label>
        <span class="compact-value">{{ display(strokeWidth) }}px</span>
      </div>
      <input
        id="edit-stroke-range"
        class="compact-range"
        type="range"
        :min="STROKE_MIN"
        :max="STROKE_MAX"
        :step="STROKE_STEP"
        :value="strokeWidth"
        aria-label="Stroke width"
        @input="onWidth"
      />
    </div>
  </section>

  <section v-else class="icon-properties" aria-label="Properties">
    <div class="prop-group">
      <div class="group-head">
        <span>Layout</span>
        <span class="group-meta">{{ editor.CANVAS }} × {{ editor.CANVAS }}</span>
      </div>
      <div class="prop-row">
        <label class="measure">
          <span class="measure-key">W</span>
          <input :value="editor.CANVAS" type="text" disabled aria-label="Width" />
        </label>
        <label class="measure">
          <span class="measure-key">H</span>
          <input :value="editor.CANVAS" type="text" disabled aria-label="Height" />
        </label>
        <span class="row-icon" title="Fixed 24 × 24 frame">
          <UiIcon name="Link2" :size="14" :stroke-width="1.8" />
        </span>
      </div>
      <div v-if="radiusEditable" class="prop-row radius-row">
        <span class="row-label">Corner</span>
        <input
          class="radius-range"
          type="range"
          min="0"
          :max="radiusLimit"
          step="0.5"
          :value="cornerRadius"
          aria-label="Corner radius"
          @input="onRadius"
        />
        <input
          class="measure is-compact"
          type="number"
          min="0"
          :max="radiusLimit"
          step="0.5"
          :value="cornerRadius"
          aria-label="Corner radius value"
          @input="onRadius"
        />
      </div>
    </div>

    <div class="prop-group">
      <div class="group-head">
        <span>Appearance</span>
        <span class="row-icon" title="100% opacity">
          <UiIcon name="Eye" :size="14" :stroke-width="1.8" />
        </span>
      </div>
      <div class="prop-row">
        <span class="static-field">Opacity</span>
        <span class="static-value">100%</span>
        <span class="row-icon">
          <UiIcon name="Droplet" :size="14" :stroke-width="1.8" />
        </span>
      </div>
    </div>

    <div class="prop-group" :class="{ 'is-muted': paint !== 'fill' }">
      <div class="group-head">
        <span>Fill</span>
        <button
          type="button"
          class="group-action"
          :class="{ 'is-active': paint === 'fill' }"
          title="Use a fill"
          :aria-pressed="paint === 'fill'"
          @click="setPaint('fill')"
        >
          <UiIcon name="Plus" :size="14" :stroke-width="1.8" />
        </button>
      </div>
      <div v-if="paint === 'fill'" class="prop-row paint-row">
        <label class="swatch-control" title="Fill colour">
          <span class="swatch" :style="{ background: color }" />
          <input
            class="native-color"
            type="color"
            :value="color"
            aria-label="Fill colour"
            @input="onColor(($event.target as HTMLInputElement).value)"
          />
        </label>
        <input
          class="hex-input"
          :value="color.toUpperCase()"
          aria-label="Fill hex"
          spellcheck="false"
          @change="onHex"
        />
        <span class="paint-percent">100%</span>
        <span class="row-icon">
          <UiIcon name="Eye" :size="14" :stroke-width="1.8" />
        </span>
      </div>
    </div>

    <div class="prop-group" :class="{ 'is-muted': paint !== 'stroke' }">
      <div class="group-head">
        <span>Stroke</span>
        <button
          type="button"
          class="group-action"
          :class="{ 'is-active': paint === 'stroke' }"
          title="Use a stroke"
          :aria-pressed="paint === 'stroke'"
          @click="setPaint('stroke')"
        >
          <UiIcon name="Plus" :size="14" :stroke-width="1.8" />
        </button>
      </div>
      <template v-if="paint === 'stroke'">
        <div class="prop-row paint-row">
          <label class="swatch-control" title="Stroke colour">
            <span class="swatch" :style="{ background: color }" />
            <input
              class="native-color"
              type="color"
              :value="color"
              aria-label="Stroke colour"
              @input="onColor(($event.target as HTMLInputElement).value)"
            />
          </label>
          <input
            class="hex-input"
            :value="color.toUpperCase()"
            aria-label="Stroke hex"
            spellcheck="false"
            @change="onHex"
          />
          <span class="paint-percent">100%</span>
          <span class="row-icon">
            <UiIcon name="Eye" :size="14" :stroke-width="1.8" />
          </span>
        </div>
        <div class="prop-row stroke-detail">
          <span class="select-like">
            Center
            <UiIcon name="ChevronDown" :size="13" :stroke-width="1.8" />
          </span>
          <label class="measure is-width">
            <input
              :value="display(strokeWidth)"
              type="number"
              min="0.5"
              max="12"
              step="0.25"
              aria-label="Stroke width"
              @input="onWidth"
            />
            <span class="measure-key">px</span>
          </label>
          <span class="row-icon" title="Round cap">
            <UiIcon name="Circle" :size="14" :stroke-width="1.8" />
          </span>
          <span class="row-icon" title="Round join">
            <UiIcon name="Spline" :size="14" :stroke-width="1.8" />
          </span>
        </div>
      </template>
      <p v-else class="empty-note">No stroke on this icon.</p>
    </div>
  </section>
</template>

<style scoped>
.icon-properties {
  display: flex;
  flex-direction: column;
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
  overflow: hidden;
}

.prop-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 15px;
}

.prop-group + .prop-group {
  border-top: 1px solid var(--line);
}

.prop-group.is-muted {
  color: var(--muted);
}

.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 18px;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 550;
  letter-spacing: 0.01em;
}

.is-muted .group-head {
  color: var(--muted);
}

.group-meta {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0;
}

.group-action {
  display: grid;
  width: 20px;
  height: 20px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.group-action:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.group-action.is-active {
  color: var(--ink);
}

.prop-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.measure {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--paper);
}

.measure-key {
  flex: 0 0 auto;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
}

.measure input {
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 11px;
  text-align: right;
  outline: none;
}

.measure.is-compact {
  flex: 0 0 62px;
}

.measure.is-compact input {
  font-size: 11px;
}

.measure.is-width {
  flex: 0 0 78px;
  gap: 4px;
}

.measure.is-width input {
  text-align: left;
}

.measure input::-webkit-outer-spin-button,
.measure input::-webkit-inner-spin-button {
  margin: 0;
  appearance: none;
}

.row-icon {
  display: grid;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  place-items: center;
  color: var(--muted);
}

.radius-row {
  padding-top: 2px;
}

.row-label {
  flex: 0 0 52px;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
}

.radius-range {
  flex: 1;
  min-width: 0;
  height: 2px;
  border-radius: 999px;
  background: var(--line);
  appearance: none;
}

.radius-range::-webkit-slider-thumb {
  width: 12px;
  height: 12px;
  border: 1.5px solid var(--ink);
  border-radius: 999px;
  background: var(--paper-card);
  appearance: none;
  cursor: pointer;
}

.static-field,
.static-value {
  flex: 1;
  height: 32px;
  padding: 0 9px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--paper);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 30px;
}

.static-value {
  flex: 0 0 72px;
  text-align: right;
}

.paint-row {
  gap: 8px;
}

.swatch-control {
  position: relative;
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
  cursor: pointer;
}

.swatch {
  position: absolute;
  inset: 0;
}

.native-color {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.hex-input {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 10px;
  outline: none;
}

.hex-input:focus {
  border-color: var(--line-strong);
}

.paint-percent {
  flex: 0 0 auto;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
}

.stroke-detail {
  gap: 6px;
}

.select-like {
  display: flex;
  flex: 0 0 96px;
  align-items: center;
  justify-content: space-between;
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 10px;
}

.icon-properties.is-compact {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  overflow: visible;
}

.is-compact .prop-group {
  padding: 0;
}

.is-compact .prop-group + .prop-group {
  padding-top: 18px;
  border-top: 1px solid var(--line);
  margin-top: 18px;
}

.compact-value {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.02em;
}

.compact-label {
  color: var(--ink);
  font-size: var(--text-small);
  font-weight: 450;
}

.compact-colors {
  display: grid;
  grid-template-columns: repeat(6, 32px);
  gap: 10px;
  margin-top: 12px;
}

.compact-swatch {
  display: grid;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
  place-items: center;
}

.compact-swatch > span {
  display: grid;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  place-items: center;
  box-shadow: inset 0 0 0 1px rgba(27, 26, 22, 0.12);
}

.compact-swatch > span.is-gradient {
  background: conic-gradient(
    from 0deg,
    #f05a35,
    #c98918,
    #3f7a58,
    #0e8b8b,
    #2d5bff,
    #7652c9,
    #d63f70,
    #f05a35
  );
}

.compact-swatch:hover > span {
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

.compact-swatch.is-active > span,
.compact-swatch.is-open > span {
  box-shadow: inset 0 0 0 2px var(--ink);
}

.compact-range {
  width: 100%;
  height: 2px;
  margin: 18px 0 4px;
  border: 0;
  border-radius: 999px;
  background: var(--line);
  appearance: none;
  outline: none;
}

.compact-range::-webkit-slider-thumb {
  width: 16px;
  height: 16px;
  border: 1.5px solid var(--ink);
  border-radius: 999px;
  background: var(--paper-card);
  appearance: none;
  cursor: pointer;
}

.compact-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border: 1.5px solid var(--ink);
  border-radius: 999px;
  background: var(--paper-card);
  cursor: pointer;
}

.empty-note {
  margin: 0;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: 11px;
}
</style>
