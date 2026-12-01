<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import UiIcon from '@/components/UiIcon.vue'
import {
  PRESET_COLORS,
  SIZE_MAX,
  SIZE_MIN,
  SIZE_STEP,
  STROKE_OPTIONS,
} from '@/constants/settings'
import type { CategoryId } from '@/data/icon-categories'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { contrastOn } from '@/utils/color'

const numberFormat = new Intl.NumberFormat('en-US')

const library = useLibraryStore()
const settings = useSettingsStore()
const { categories, category } = storeToRefs(library)
const { color, strokeWidth, size, isCustomColor, sizeProgress } =
  storeToRefs(settings)

const rangeStyle = computed<Record<string, string>>(() => ({
  '--progress': `${sizeProgress.value}%`,
}))

const selectCategory = (id: CategoryId) => {
  library.setCategory(id)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const setFromRange = (event: Event) => {
  settings.setSize(Number((event.target as HTMLInputElement).value))
}

const selectCustomColor = (event: Event) => {
  settings.setColor((event.target as HTMLInputElement).value)
}
</script>

<template>
  <aside class="left-sidebar" aria-label="Appearance and categories">
    <div class="appearance">
      <div class="color-grid" role="group" aria-label="Icon color">
        <button
          v-for="preset in PRESET_COLORS"
          :key="preset"
          type="button"
          class="swatch"
          :class="{ 'is-active': color === preset }"
          :aria-label="`Use color ${preset}`"
          :aria-pressed="color === preset"
          :title="preset"
          @click="settings.setColor(preset)"
        >
          <span
            class="swatch-fill"
            :style="{ backgroundColor: preset }"
          >
            <UiIcon
              v-if="color === preset"
              name="Check"
              :size="12"
              :stroke-width="2.6"
              :color="contrastOn(preset)"
            />
          </span>
        </button>

        <label
          class="swatch swatch-custom"
          :class="{ 'is-active': isCustomColor }"
          title="Custom color"
        >
          <span
            class="swatch-fill"
            :class="{ 'is-gradient': !isCustomColor }"
            :style="isCustomColor ? { backgroundColor: color } : undefined"
          >
            <UiIcon
              v-if="isCustomColor"
              name="Check"
              :size="12"
              :stroke-width="2.6"
              :color="contrastOn(color)"
            />
            <UiIcon
              v-else
              name="Plus"
              :size="12"
              :stroke-width="2.4"
              color="#fffdf7"
            />
          </span>
          <input
            type="color"
            :value="color"
            aria-label="Choose a custom color"
            @input="selectCustomColor"
          />
        </label>
      </div>

      <div class="stroke-options" role="group" aria-label="Stroke width">
        <button
          v-for="width in STROKE_OPTIONS"
          :key="width"
          type="button"
          class="stroke-option"
          :class="{ 'is-active': strokeWidth === width }"
          :aria-label="`Stroke width ${width}`"
          :aria-pressed="strokeWidth === width"
          :title="`Stroke ${width}`"
          @click="settings.setStrokeWidth(width)"
        >
          <span
            class="stroke-sample"
            :style="{ height: `${width}px` }"
            aria-hidden="true"
          />
          <span class="stroke-value" aria-hidden="true">{{ width }}</span>
        </button>
      </div>

      <div class="size-control">
        <div class="size-stepper">
          <button
            type="button"
            class="mini-button"
            :disabled="size <= SIZE_MIN"
            aria-label="Decrease icon size"
            title="Decrease size"
            @click="settings.decreaseSize()"
          >
            <UiIcon name="Minus" :size="13" />
          </button>

          <output class="size-output" aria-label="Icon size">
            {{ size }}
          </output>

          <button
            type="button"
            class="mini-button"
            :disabled="size >= SIZE_MAX"
            aria-label="Increase icon size"
            title="Increase size"
            @click="settings.increaseSize()"
          >
            <UiIcon name="Plus" :size="13" />
          </button>
        </div>

        <input
          class="size-range"
          type="range"
          :min="SIZE_MIN"
          :max="SIZE_MAX"
          :step="SIZE_STEP"
          :value="size"
          :style="rangeStyle"
          :aria-valuetext="`${size} pixels`"
          aria-label="Icon size"
          @input="setFromRange"
        />
      </div>
    </div>

    <div class="divider" aria-hidden="true" />

    <nav class="categories" aria-label="Categories">
      <button
        v-for="item in categories"
        :key="item.id"
        type="button"
        class="category"
        :class="{ 'is-active': category === item.id }"
        :aria-pressed="category === item.id"
        @click="selectCategory(item.id)"
      >
        <span class="category-label">{{ item.label }}</span>
        <span class="category-count">
          {{ numberFormat.format(item.count) }}
        </span>
      </button>
    </nav>
  </aside>
</template>

<style scoped>
.left-sidebar {
  position: sticky;
  top: 64px;
  max-height: calc(100vh - 64px);
  padding: 20px 0 24px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.appearance {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.color-grid {
  display: grid;
  grid-template-columns: repeat(5, 36px);
  gap: 8px;
}

.swatch {
  position: relative;
  display: grid;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}

.swatch::before {
  position: absolute;
  inset: 0;
  border: 1.5px solid transparent;
  border-radius: inherit;
  content: '';
  pointer-events: none;
  transition: border-color 150ms ease;
}

.swatch:hover::before {
  border-color: var(--line-strong);
}

.swatch.is-active::before {
  border-color: var(--ink);
}

.swatch-fill {
  display: grid;
  width: 25px;
  height: 25px;
  place-items: center;
  border-radius: 50%;
  box-shadow:
    inset 0 0 0 1px rgba(0, 0, 0, 0.08),
    0 1px 2px rgba(27, 26, 22, 0.06);
  transition: transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.swatch:hover .swatch-fill {
  transform: scale(1.08);
}

.swatch.is-active .swatch-fill {
  transform: scale(0.88);
}

.swatch-fill.is-gradient {
  background: conic-gradient(
    from 210deg,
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

.swatch-custom {
  overflow: hidden;
}

.swatch-custom input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  opacity: 0;
  cursor: pointer;
}

.stroke-options {
  display: grid;
  grid-template-columns: repeat(5, 36px);
  gap: 8px;
}

.stroke-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 40px;
  gap: 6px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.stroke-option:hover {
  background: rgba(27, 26, 22, 0.045);
}

.stroke-option.is-active {
  background: var(--ink);
  color: var(--cream);
}

.stroke-sample {
  width: 18px;
  border-radius: 999px;
  background: currentColor;
}

.stroke-value {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.02em;
  line-height: 1;
  opacity: 0.5;
}

.stroke-option.is-active .stroke-value {
  opacity: 0.65;
}

.size-control {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 4px;
}

.size-stepper {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.mini-button {
  display: grid;
  width: 27px;
  height: 27px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background-color 150ms ease,
    color 150ms ease,
    opacity 150ms ease;
}

.mini-button:hover:not(:disabled) {
  border-color: var(--ink);
  background: var(--ink);
  color: var(--cream);
}

.mini-button:disabled {
  cursor: default;
  opacity: 0.3;
}

.size-output {
  min-width: 38px;
  font-family: var(--font-mono);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.04em;
  line-height: 1;
  text-align: center;
}

.size-range {
  width: 100%;
  height: 18px;
  margin: 0;
  padding: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.size-range::-webkit-slider-runnable-track {
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--ink) 0 var(--progress),
    var(--line) var(--progress) 100%
  );
}

.size-range::-webkit-slider-thumb {
  width: 13px;
  height: 13px;
  margin-top: -5.5px;
  appearance: none;
  border: 1.5px solid var(--ink);
  border-radius: 50%;
  background: var(--paper-card);
  box-shadow: 0 1px 3px rgba(27, 26, 22, 0.12);
  transition: transform 140ms ease;
}

.size-range:hover::-webkit-slider-thumb {
  transform: scale(1.08);
}

.size-range::-moz-range-track {
  height: 2px;
  border-radius: 999px;
  background: var(--line);
}

.size-range::-moz-range-progress {
  height: 2px;
  border-radius: 999px;
  background: var(--ink);
}

.size-range::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border: 1.5px solid var(--ink);
  border-radius: 50%;
  background: var(--paper-card);
}

.divider {
  height: 1px;
  margin: 20px 0 12px;
  background: var(--line);
}

.categories {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.category {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  text-align: left;
  transition:
    background-color 150ms ease,
    color 150ms ease;
}

.category:hover {
  background: rgba(27, 26, 22, 0.045);
  color: var(--ink);
}

.category.is-active {
  background: var(--ink);
  color: var(--cream);
}

.category-label {
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 450;
  letter-spacing: 0.005em;
}

.category-count {
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: -0.02em;
  opacity: 0.52;
}

.category.is-active .category-count {
  opacity: 0.6;
}

@media (max-width: 1180px) {
  .left-sidebar {
    max-height: calc(100vh - 64px);
  }

  .color-grid,
  .stroke-options {
    grid-template-columns: repeat(5, 34px);
    gap: 7px;
  }

  .swatch {
    width: 34px;
    height: 34px;
  }

  .swatch-fill {
    width: 23px;
    height: 23px;
  }

  .stroke-option {
    width: 34px;
  }
}

@media (max-width: 900px) {
  .left-sidebar {
    position: static;
    max-height: none;
    padding: 16px 0 0;
    overflow: visible;
  }

  .color-grid,
  .stroke-options {
    grid-template-columns: repeat(5, 34px);
  }

  .categories {
    flex-direction: row;
    padding-bottom: 4px;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .categories::-webkit-scrollbar {
    display: none;
  }

  .category {
    flex: 0 0 auto;
    width: auto;
    gap: 12px;
    padding: 7px 10px;
    border: 1px solid var(--line);
    white-space: nowrap;
  }
}
</style>
