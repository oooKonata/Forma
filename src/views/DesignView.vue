<script setup lang="ts">
import { ref } from 'vue'
import FormSelect from '@/components/FormSelect.vue'
import UiIcon from '@/components/UiIcon.vue'
import IconLattice from '@/components/IconLattice.vue'

const demoLibrary = ref('lucide')
const demoCategory = ref('my-icons')
const demoLibraries = [
  { value: 'lucide', label: 'Lucide' },
  { value: 'my-icons', label: 'My icons' },
  { value: 'archive', label: 'Archive' },
]
const demoCategories = [
  { value: 'my-icons', label: 'My icons' },
  { value: 'navigation', label: 'Navigation' },
  { value: 'interface', label: 'Interface' },
]

/**
 * A visual reference, not a token sheet. Every specimen is drawn with the
 * product's own components and sizes, so the page is both the drawing and the
 * regression check. Labels stay short: the example is the specification.
 */

type Swatch = { name: string; token?: string; value?: string; note: string }

const coreColours: Swatch[] = [
  { name: 'Paper', token: '--paper', note: 'Page ground' },
  { name: 'Card', token: '--paper-card', note: 'Panels and tiles' },
  { name: 'Raised', token: '--paper-raised', note: 'Hover and focus' },
  { name: 'Ink', token: '--ink', note: 'Text and strokes' },
  { name: 'Muted', token: '--muted', note: 'Secondary text' },
  { name: 'Line', token: '--line', note: 'Borders and dividers' },
  { name: 'Line strong', token: '--line-strong', note: 'Hover and active rings' },
]

const supportColours: Swatch[] = [
  { name: 'Accent', token: '--accent', note: 'Primary action, selection' },
  { name: 'Accent press', token: '--accent-press', note: 'Primary hover' },
  { name: 'Cream', token: '--cream', note: 'Text on accent' },
  { name: 'Tooltip', token: '--tooltip-bg', note: 'Hover labels' },
  { name: 'Hover fill', token: '--hover-fill', note: 'Rows and menus' },
  { name: 'Thumb', value: 'rgba(27,26,22,0.18)', note: 'Scrollbar thumb' },
]

type TypeRow = {
  sample: string
  note: string
  size: number
  weight: number
  line: number
  serif?: boolean
  mono?: boolean
}

const typeScale: TypeRow[] = [
  { sample: 'Caption', note: 'Counters, keyboard hints', size: 10, weight: 400, line: 12 },
  { sample: 'Small', note: 'Field labels, tags, anchors', size: 12, weight: 450, line: 16 },
  { sample: 'Body', note: 'Controls, navigation, paragraphs', size: 14, weight: 400, line: 20 },
  { sample: 'Title', note: 'Library section titles', size: 16, weight: 500, line: 24 },
  { sample: 'Heading', note: 'Icon name in the preview', size: 20, weight: 500, line: 24 },
  { sample: 'Page title', note: 'Edit icon, empty states', size: 24, weight: 550, line: 30 },
  { sample: 'Forma', note: 'Wordmark only', size: 28, weight: 400, line: 32, serif: true },
]

const spaceScale = [
  { step: 2, note: 'Inside a tight row' },
  { step: 4, note: 'Icon and label' },
  { step: 8, note: 'Grid gap, field stacks' },
  { step: 12, note: 'Inline groups' },
  { step: 16, note: 'Field gaps' },
  { step: 24, note: 'Panel and column padding' },
  { step: 32, note: 'Workspace gap, sections' },
  { step: 48, note: 'Divider band, breathing room' },
]

const radii = [
  { value: '6px', note: 'Menu rows, chips' },
  { value: '8px', note: 'Inputs, frames, notices' },
  { value: '12px', note: 'Cards, panels, tiles' },
  { value: '999px', note: 'Pills, search, swatches' },
]

const iconSizes = [
  { size: 12, note: 'Check inside a swatch' },
  { size: 14, note: 'Clear inside search' },
  { size: 16, note: 'Controls and actions' },
  { size: 20, note: 'Default glyph' },
  { size: 24, note: 'Library tiles' },
  { size: 96, note: 'Empty states' },
]

type Layout = {
  code: string
  name: string
  spec: string
  note: string
  segments: { size: number; label: string; main?: boolean }[]
}

const layouts: Layout[] = [
  {
    code: '1',
    name: 'One column',
    spec: '1368',
    note: 'Reading, a single canvas or a form. One scroll source; no rails.',
    segments: [{ size: 1368, label: '1fr · 1368', main: true }],
  },
  {
    code: '2',
    name: 'Two columns',
    spec: '280 / 1fr',
    note: 'An index or control rail beside the content. The rail is fixed, the main column takes the rest.',
    segments: [
      { size: 280, label: '280' },
      { size: 1088, label: '1fr · 1088', main: true },
    ],
  },
  {
    code: '3',
    name: 'Three columns',
    spec: '280 / 808 / 280',
    note: 'Controls, a fixed working column and an inspector. Each column owns its own scroll.',
    segments: [
      { size: 280, label: '280' },
      { size: 808, label: '808', main: true },
      { size: 280, label: '280' },
    ],
  },
]

const tileGrid = Array.from({ length: 6 }, (_, index) => index)
const swatchRow = ['#1b1a16', '#2d5bff', '#8a5cf6', '#ff5a36', '#d8a33a', '#3f7a58']
</script>

<template>
  <section class="design-page" aria-label="Design system">
    <header class="design-head">
      <p class="eyebrow">Design system</p>
      <h1 class="design-title">Forma</h1>
      <p class="design-lede">
        A visual reference for the Forma interface: the palette, the type, the
        rhythm and the pieces that repeat. The examples are the specification —
        match what you see, not a table of numbers.
      </p>
    </header>

    <!-- 01 Colour -->
    <section class="spec-section" aria-labelledby="spec-colour">
      <div class="spec-rail">
        <span class="spec-index">01</span>
        <h2 id="spec-colour" class="spec-title">Colour</h2>
        <p class="spec-note">
          A warm paper ground with ink text. Accent is reserved for the primary
          action and the current selection — never decoration.
        </p>
      </div>
      <div class="spec-body">
        <h3 class="spec-subtitle">Surfaces &amp; text</h3>
        <ul class="swatch-grid is-core">
          <li v-for="item in coreColours" :key="item.token" class="swatch-card">
            <span class="swatch-chip" :style="{ background: `var(${item.token})` }" />
            <span class="swatch-name">{{ item.name }}</span>
            <span class="swatch-note">{{ item.note }}</span>
          </li>
        </ul>

        <h3 class="spec-subtitle">Accent &amp; support</h3>
        <ul class="swatch-grid is-support">
          <li v-for="item in supportColours" :key="item.name" class="swatch-card">
            <span
              class="swatch-chip"
              :style="{
                background: item.token ? `var(${item.token})` : item.value,
              }"
            />
            <span class="swatch-name">{{ item.name }}</span>
            <span class="swatch-note">{{ item.note }}</span>
          </li>
        </ul>
      </div>
    </section>

    <!-- 02 Type -->
    <section class="spec-section" aria-labelledby="spec-type">
      <div class="spec-rail">
        <span class="spec-index">02</span>
        <h2 id="spec-type" class="spec-title">Type</h2>
        <p class="spec-note">
          One UI family, one wordmark family, one code family. Keep the scale
          small and even; every size carries a fixed line-height so rows align.
        </p>
      </div>
      <div class="spec-body">
        <div class="family-grid">
          <article class="family-card">
            <p class="family-label">UI</p>
            <p class="family-sample">Aa</p>
            <p class="family-note">Inter Variable — everything except the wordmark and code.</p>
          </article>
          <article class="family-card">
            <p class="family-label">Display</p>
            <p class="family-sample is-serif">Aa</p>
            <p class="family-note">Instrument Serif — the “Forma.” wordmark only.</p>
          </article>
          <article class="family-card">
            <p class="family-label">Code</p>
            <p class="family-sample is-mono">Aa</p>
            <p class="family-note">System mono — SVG source only.</p>
          </article>
        </div>

        <ul class="type-list">
          <li v-for="row in typeScale" :key="row.sample">
            <span
              class="type-sample"
              :class="{ 'is-serif': row.serif, 'is-mono': row.mono }"
              :style="{
                fontSize: `${row.size}px`,
                fontWeight: row.weight,
                lineHeight: `${row.line}px`,
              }"
            >
              {{ row.sample }}
            </span>
            <span class="type-use">{{ row.note }}</span>
          </li>
        </ul>
      </div>
    </section>

    <!-- 03 Spacing -->
    <section class="spec-section" aria-labelledby="spec-space">
      <div class="spec-rail">
        <span class="spec-index">03</span>
        <h2 id="spec-space" class="spec-title">Spacing</h2>
        <p class="spec-note">
          Every gap and pad comes from the 4px ladder. Odd values are not part of
          the system; if a layout needs 18, the layout is wrong.
        </p>
      </div>
      <div class="spec-body">
        <ul class="space-list">
          <li v-for="item in spaceScale" :key="item.step" class="space-row">
            <span class="space-bar" :style="{ width: `${item.step * 3}px` }" />
            <span class="space-note">{{ item.note }}</span>
          </li>
        </ul>
      </div>
    </section>

    <!-- 04 Radius -->
    <section class="spec-section" aria-labelledby="spec-radius">
      <div class="spec-rail">
        <span class="spec-index">04</span>
        <h2 id="spec-radius" class="spec-title">Radius</h2>
        <p class="spec-note">
          Radius follows the size of the thing it rounds: the bigger the surface,
          the larger the curve. Pills are fully round.
        </p>
      </div>
      <div class="spec-body">
        <ul class="radius-grid">
          <li v-for="item in radii" :key="item.value" class="radius-card">
            <span class="radius-box" :style="{ borderRadius: item.value }" />
            <span class="radius-note">{{ item.note }}</span>
          </li>
        </ul>
      </div>
    </section>

    <!-- 05 Controls -->
    <section class="spec-section" aria-labelledby="spec-controls">
      <div class="spec-rail">
        <span class="spec-index">05</span>
        <h2 id="spec-controls" class="spec-title">Controls</h2>
        <p class="spec-note">
          One control height, pill buttons, softly rounded fields, one icon size
          inside controls. A quiet action keeps the same shape without the fill.
        </p>
      </div>
      <div class="spec-body">
        <div class="spec-block">
          <h3 class="spec-subtitle">Buttons</h3>
          <div class="spec-row">
            <button type="button" class="btn is-primary">
              <UiIcon name="Copy" :size="16" />
              <span>Copy</span>
            </button>
            <button type="button" class="btn">
              <UiIcon name="Download" :size="16" />
              <span>Download</span>
            </button>
            <button type="button" class="btn is-icon" aria-label="Upload">
              <UiIcon name="Upload" :size="16" />
            </button>
            <button type="button" class="btn is-quiet">
              <UiIcon name="ArrowLeft" :size="16" />
              <span>Library</span>
            </button>
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Fields</h3>
          <div class="field-row">
            <div class="demo-field">
              <span class="demo-label">Name</span>
              <input class="demo-input" value="arrow-left" />
            </div>
            <div class="demo-field">
              <span class="demo-label">Library</span>
              <FormSelect v-model="demoLibrary" :options="demoLibraries" label="Library" />
            </div>
            <div class="demo-field">
              <span class="demo-label">Category</span>
              <FormSelect v-model="demoCategory" :options="demoCategories" label="Category" />
            </div>
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Search</h3>
          <div class="demo-search">
            <UiIcon name="Search" :size="16" :stroke-width="1.9" />
            <span class="demo-search-text">Search icons</span>
            <kbd class="demo-kbd">/</kbd>
          </div>
        </div>
      </div>
    </section>

    <!-- 06 Icons -->
    <section class="spec-section" aria-labelledby="spec-icons">
      <div class="spec-rail">
        <span class="spec-index">06</span>
        <h2 id="spec-icons" class="spec-title">Icons</h2>
        <p class="spec-note">
          One family, one stroke, round caps. Size follows context — a control
          glyph, a tile, a full-bleed preview — and always lands on whole pixels.
        </p>
      </div>
      <div class="spec-body">
        <ul class="icon-grid">
          <li v-for="item in iconSizes" :key="item.size" class="icon-card">
            <span class="icon-stage" :class="{ 'is-tall': item.size >= 96 }">
              <UiIcon name="Sparkles" :size="item.size" />
            </span>
            <span class="icon-note">{{ item.note }}</span>
          </li>
        </ul>
      </div>
    </section>

    <!-- 07 Components -->
    <section class="spec-section" aria-labelledby="spec-components">
      <div class="spec-rail">
        <span class="spec-index">07</span>
        <h2 id="spec-components" class="spec-title">Components</h2>
        <p class="spec-note">
          The pieces that carry the library: the tile, the preview panel, the
          anchor row, the action row and the colour swatch.
        </p>
      </div>
      <div class="spec-body">
        <div class="spec-block">
          <h3 class="spec-subtitle">Icon tile</h3>
          <div class="tile-row">
            <span
              v-for="index in tileGrid"
              :key="index"
              class="demo-tile"
              :class="{ 'is-active': index === 1, 'has-dot': index === 2 }"
            >
              <UiIcon :name="index === 1 ? 'Search' : 'Home'" :size="24" />
            </span>
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Preview panel</h3>
          <div class="preview-demo">
            <div class="demo-preview-frame">
              <IconLattice :cells="24" />
              <UiIcon name="Home" :size="96" />
            </div>
            <div class="demo-preview-meta">
              <div class="demo-preview-name-row">
                <span class="demo-preview-name">home</span>
                <span class="demo-copy-name"><UiIcon name="Copy" :size="16" /></span>
              </div>
              <span class="demo-preview-tag">Navigation</span>
            </div>
            <div class="demo-actions is-panel">
              <span class="demo-action is-wide">
                <UiIcon name="Copy" :size="16" />
                <span>Copy</span>
              </span>
              <span class="demo-action"><UiIcon name="Download" :size="16" /></span>
              <span class="demo-action"><UiIcon name="Sparkles" :size="16" /></span>
              <span class="demo-action"><UiIcon name="Trash2" :size="16" /></span>
            </div>
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Anchor row</h3>
          <div class="demo-anchor">
            <span>Arrows</span>
            <span class="demo-count">214</span>
          </div>
          <div class="demo-anchor is-active">
            <span>All</span>
            <span class="demo-count">2,168</span>
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Action row</h3>
          <div class="demo-actions is-panel">
            <span class="demo-action is-wide">
              <UiIcon name="Download" :size="16" />
              <span>Download</span>
            </span>
            <span class="demo-action"><UiIcon name="Copy" :size="16" /></span>
            <span class="demo-action"><UiIcon name="Sparkles" :size="16" /></span>
            <span class="demo-action"><UiIcon name="Trash2" :size="16" /></span>
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Colour swatch</h3>
          <div class="swatch-row">
            <span
              v-for="colour in swatchRow"
              :key="colour"
              class="demo-swatch"
              :style="{ background: colour }"
            />
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Empty library</h3>
          <div class="demo-empty">
            <UiIcon name="Upload" :size="32" :stroke-width="1.35" />
            <span class="demo-empty-text">This library is empty</span>
            <span class="demo-empty-action">
              <UiIcon name="Upload" :size="16" />
              <span>Upload icon</span>
            </span>
          </div>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Empty search</h3>
          <div class="demo-no-results">
            <UiIcon name="Bird" :size="96" :stroke-width="1" />
            <span class="demo-no-results-title">No results for “arrow”</span>
            <span class="demo-no-results-note">This little bird couldn’t find it either.</span>
            <span class="demo-no-results-action">Clear search &amp; try again</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 08 Layout -->
    <section class="spec-section" aria-labelledby="spec-layout">
      <div class="spec-rail">
        <span class="spec-index">08</span>
        <h2 id="spec-layout" class="spec-title">Layout</h2>
        <p class="spec-note">
          Column count follows the job, not the route: one column for reading or
          a single working surface, two when an index or control rail sits beside
          the content, three when the work needs controls, canvas and inspector
          at once.
        </p>
      </div>
      <div class="spec-body">
        <h3 class="spec-subtitle">Column layouts</h3>
        <div class="template-list">
          <article
            v-for="layout in layouts"
            :key="layout.code"
            class="template-row"
          >
            <span class="template-code">{{ layout.code }}</span>
            <div class="template-info">
              <div class="template-heading">
                <strong>{{ layout.name }}</strong>
                <span>{{ layout.spec }}</span>
              </div>
              <p class="template-note">{{ layout.note }}</p>
              <div class="template-bars" aria-hidden="true">
                <span
                  v-for="(segment, index) in layout.segments"
                  :key="index"
                  class="template-segment"
                  :class="{ 'is-main': segment.main }"
                  :style="{ flexGrow: segment.size }"
                >
                  {{ segment.label }}
                </span>
              </div>
            </div>
          </article>
        </div>
        <p class="layout-footnote">
          The canvas is fixed at 1416 with 24px page padding; below that the
          window scrolls sideways rather than squeezing a column.
        </p>
      </div>
    </section>
  </section>
</template>

<style scoped>
.design-page {
  display: flex;
  flex-direction: column;
  gap: 64px;
  width: 100%;
  padding: 32px 0 24px;
}

.design-head {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 720px;
}

.eyebrow {
  margin: 0;
  color: var(--accent);
  font-size: var(--text-small);
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.design-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 44px;
  font-weight: 400;
  letter-spacing: -0.01em;
  line-height: 1;
}

.design-lede {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-body);
  line-height: 1.6;
}

.spec-section {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 40px;
  padding-top: 32px;
  border-top: 1px solid var(--line);
}

.spec-rail {
  position: sticky;
  top: 24px;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.spec-index {
  color: var(--line-strong);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  letter-spacing: 0.08em;
}

.spec-title {
  margin: 0;
  font-size: var(--text-heading);
  font-weight: 550;
  letter-spacing: -0.01em;
}

.spec-note {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.6;
}

.spec-body {
  display: flex;
  flex-direction: column;
  gap: 32px;
  min-width: 0;
}

.spec-subtitle {
  margin: 0 0 12px;
  color: var(--muted);
  font-size: var(--text-small);
  font-weight: 500;
}

.spec-block {
  display: flex;
  flex-direction: column;
}

/* Colour */

.swatch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.swatch-grid.is-core {
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.swatch-grid.is-support {
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

.swatch-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.swatch-chip {
  height: 64px;
  margin-bottom: 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
}

.swatch-name {
  font-size: var(--text-body);
  font-weight: 500;
}

.swatch-note,
.radius-note,
.space-note,
.icon-note,
.type-use {
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}

/* Type */

.family-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 32px;
}

.family-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.family-label {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-caption);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.family-sample {
  margin: 4px 0 8px;
  font-size: 40px;
  line-height: 1;
}

.family-sample.is-serif {
  font-family: var(--font-serif);
}

.family-sample.is-mono {
  font-family: var(--font-mono);
  font-size: 34px;
}

.family-note {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}

.type-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.type-list li {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  align-items: baseline;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}

.type-sample {
  display: block;
}

.type-sample.is-serif {
  font-family: var(--font-serif);
}

.type-use {
  display: block;
  margin-top: 2px;
}

/* Spacing */

.space-list,
.radius-grid,
.icon-grid {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.space-row {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}

.space-bar {
  height: 8px;
  border-radius: 2px;
  background: var(--accent);
  opacity: 0.85;
}

/* Radius */

.radius-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
}

.radius-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.radius-box {
  height: 72px;
  margin-bottom: 6px;
  border: 1px solid var(--line-strong);
  background: var(--paper-card);
}

/* Controls */

.spec-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 36px;
  padding: 0 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: inherit;
  font-size: var(--text-body);
  font-weight: 500;
  line-height: 36px;
  cursor: default;
}

.btn.is-primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.btn.is-icon {
  width: 36px;
  padding: 0;
}

.btn.is-quiet {
  border-color: var(--line);
  background: transparent;
  color: var(--ink);
}

.field-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 16px;
}

.demo-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.demo-label {
  color: var(--muted);
  font-size: var(--text-small);
}

.demo-input {
  height: 36px;
  padding: 0 7px 0 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  font: inherit;
  font-size: var(--text-body);
  font-weight: 450;
}

.demo-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 256px;
  height: 36px;
  padding: 0 7px 0 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--muted);
}

.demo-search-text {
  flex: 1;
  font-size: var(--text-body);
}

.demo-kbd {
  padding: 0 5px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  line-height: 16px;
}

/* Icons */

.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
}

.icon-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.icon-stage {
  display: grid;
  place-items: center;
  height: 96px;
  margin-bottom: 6px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.icon-stage.is-tall {
  height: 148px;
}

.tile-row,
.swatch-row {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.demo-tile {
  position: relative;
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border: 1px solid var(--paper-card);
  border-radius: 12px;
  background: var(--paper-card);
}

.demo-tile.is-active {
  border-color: var(--accent);
}

.demo-tile.has-dot::after {
  content: '';
  position: absolute;
  top: 7px;
  right: 7px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0.55;
}

.preview-demo {
  display: flex;
  flex-direction: column;
  width: 256px;
  margin-bottom: 12px;
}

.demo-preview-frame {
  position: relative;
  display: grid;
  width: 100%;
  aspect-ratio: 1;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
}

.demo-preview-frame > :deep(svg:not(.lattice)) {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
}

.demo-preview-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 0;
}

.demo-preview-name-row {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  line-height: 24px;
}

.demo-preview-name {
  overflow: hidden;
  font-size: var(--text-heading);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.demo-copy-name {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  color: var(--muted);
}

.demo-preview-tag {
  color: var(--muted);
  font-size: var(--text-small);
}

.demo-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.demo-actions.is-panel {
  width: 256px;
  margin-bottom: 0;
}

.demo-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 36px;
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  font-size: var(--text-body);
  font-weight: 500;
}

.demo-action.is-wide {
  width: 124px;
  padding: 0;
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.demo-anchor {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0;
  color: var(--ink);
  font-size: var(--text-small);
  font-weight: 450;
}

.demo-anchor.is-active {
  color: var(--accent);
}

.demo-count {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
}

.demo-anchor.is-active .demo-count {
  color: var(--accent);
}

.demo-swatch {
  width: 36px;
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 50%;
}

.demo-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 240px;
  margin-bottom: 12px;
  border: 1px dashed var(--line-strong);
  border-radius: 8px;
  color: var(--ink);
}

.demo-empty > svg {
  opacity: 0.55;
}

.demo-empty-text {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-small);
}

.demo-empty-action,
.demo-no-results-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 34px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  font-size: var(--text-body);
  font-weight: 500;
}

.demo-no-results {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 32px 0;
}

.demo-no-results > svg {
  color: var(--ink);
}

.demo-no-results-title {
  margin-top: 16px;
  font-size: 24px;
  font-weight: 500;
  line-height: 1.35;
}

.demo-no-results-note {
  color: var(--muted);
  font-size: var(--text-body);
}

.demo-no-results-action {
  margin-top: 16px;
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

/* Layout */

.template-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.template-row {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.template-code {
  color: var(--accent);
  font-size: var(--text-small);
  font-weight: 500;
  letter-spacing: 0.08em;
}

.template-heading {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.template-heading strong {
  font-size: var(--text-body);
  font-weight: 500;
}

.template-heading span {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
}

.template-note {
  margin: 4px 0 10px;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}

.template-bars {
  display: flex;
  gap: 4px;
}

.template-segment {
  display: flex;
  height: 24px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--paper);
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 9px;
}

.template-segment.is-main {
  border-color: var(--line-strong);
  background: var(--cream);
  color: var(--ink);
}

.template-segment.is-empty {
  border-style: dashed;
  background: transparent;
}

.layout-footnote {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.6;
}

</style>
