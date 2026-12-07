<script setup lang="ts">
import UiIcon from '@/components/UiIcon.vue'

/**
 * Living design spec. Everything on this page is rendered with the same tokens
 * and sizes the app itself uses, so it doubles as a regression check: if a
 * specimen here stops matching the product, one of the two has drifted.
 */

type Swatch = { name: string; token: string; value: string; note: string }

const coreColours: Swatch[] = [
  { name: 'Paper', token: '--paper', value: '#F7F5EF', note: 'App background' },
  {
    name: 'Card',
    token: '--paper-card',
    value: '#FCFBF7',
    note: 'Panels, buttons, tiles',
  },
  {
    name: 'Raised',
    token: '--paper-raised',
    value: '#FFFEFA',
    note: 'Hover on cards',
  },
  { name: 'Ink', token: '--ink', value: '#1B1A16', note: 'Text and icon strokes' },
  { name: 'Muted', token: '--muted', value: '#807C71', note: 'Secondary text' },
  { name: 'Line', token: '--line', value: '#E3DDD1', note: 'Borders, dividers' },
  {
    name: 'Line strong',
    token: '--line-strong',
    value: '#CBC5B8',
    note: 'Hover borders, drop zone',
  },
]

const supportColours: Swatch[] = [
  {
    name: 'Accent',
    token: '--accent',
    value: '#FF5A36',
    note: 'Primary action, selection',
  },
  {
    name: 'Accent press',
    token: '—',
    value: '#EF4A25',
    note: 'Primary hover',
  },
  { name: 'Cream', token: '--cream', value: '#F8F5ED', note: 'Text on accent' },
  {
    name: 'Tooltip',
    token: '--tooltip-bg',
    value: '#0A0A0A',
    note: 'Hover labels (white text)',
  },
  {
    name: 'Hover fill',
    token: '--hover-fill',
    value: 'rgba(27,26,22,0.045)',
    note: 'Row and menu hover',
  },
  {
    name: 'Thumb',
    token: '—',
    value: 'rgba(27,26,22,0.18)',
    note: 'Scrollbar thumb',
  },
]

type TypeRow = {
  token: string
  px: string
  weight: string
  line: string
  sample: string
  note: string
  serif?: boolean
  mono?: boolean
}

const typeScale: TypeRow[] = [
  {
    token: '--text-caption',
    px: '10',
    weight: '400',
    line: '12',
    sample: 'Caption',
    note: 'Counters, keyboard hints — the floor',
  },
  {
    token: '--text-small',
    px: '12',
    weight: '400',
    line: '16',
    sample: 'Small',
    note: 'Field labels, tags, sidebar meta',
  },
  {
    token: '--text-body',
    px: '14',
    weight: '400',
    line: '20',
    sample: 'Body',
    note: 'Controls, navigation, paragraphs',
  },
  {
    token: '--text-title',
    px: '16',
    weight: '500',
    line: '24',
    sample: 'Title',
    note: 'Card and section titles',
  },
  {
    token: '--text-heading',
    px: '20',
    weight: '500',
    line: '24',
    sample: 'Heading',
    note: 'Icon name in the preview panel',
  },
  {
    token: '—',
    px: '24',
    weight: '550',
    line: '30',
    sample: 'Page title',
    note: 'Import / Guide page titles',
  },
  {
    token: '--font-serif',
    px: '28',
    weight: '400',
    line: '32',
    sample: 'Forma',
    note: 'Wordmark only — Instrument Serif',
    serif: true,
  },
]

const spaceScale = [
  { step: '2', note: 'Menu item rhythm, swatch gap' },
  { step: '4', note: 'Icon ↔ label inside buttons' },
  { step: '6', note: 'Button icon gap, small stacks' },
  { step: '8', note: 'Grid gap, field stacks, control gap' },
  { step: '12', note: 'Panel padding, inline groups' },
  { step: '16', note: 'Card padding, preview meta block' },
  { step: '24', note: 'Column padding, section stacks' },
  { step: '32', note: 'Workspace gap, page sections' },
  { step: '48', note: 'Divider band, hero spacing' },
]

const radii = [
  { value: '6px', note: 'Inside a 8px frame: menu rows, chips, small swatches' },
  { value: '8px', note: 'Second level: inputs, selects, preview frame, notices' },
  { value: '12px', note: 'Outer level: cards, panels, tiles' },
  { value: '999px', note: 'Pills, search, swatches' },
]

const iconSizes = [
  { size: 14, note: 'Clear button inside a field' },
  { size: 16, note: 'Buttons, actions, nav search' },
  { size: 20, note: 'Section marks' },
  { size: 24, note: 'Grid tiles, preview glyph' },
]

const layoutSpec = [
  { label: 'Canvas', value: '1416px', note: 'Fixed; the window scrolls sideways below this' },
  { label: 'Sidebar', value: '280px', note: '256 content + 24 gutter' },
  { label: 'Library', value: '808px', note: '13 columns of 56 + 8 gaps' },
  { label: 'Divider', value: '48px', note: '24 rule band + 24 gutter' },
  { label: 'Top bar', value: '65px', note: '64 row + 1 hairline, full-bleed' },
  { label: 'Grid', value: '56 / 8', note: 'Tile size / gap' },
]

const tileGrid = Array.from({ length: 6 }, (_, index) => index)
</script>

<template>
  <section class="design-page" aria-label="Design system">
    <header class="design-head">
      <p class="eyebrow">Design system</p>
      <h1 class="design-title">Forma</h1>
      <p class="design-lede">
        Colour, type, spacing, controls and layout the product actually ships.
        Every specimen below is drawn with the live tokens — change a token and
        this page follows. Keep it honest: a spec that drifts is worse than none.
      </p>
      <dl class="head-meta">
        <div><dt>Version</dt><dd>0.1</dd></div>
        <div><dt>Updated</dt><dd>2026-12-04</dd></div>
        <div><dt>Base unit</dt><dd>4px</dd></div>
        <div><dt>Font</dt><dd>Inter Variable</dd></div>
      </dl>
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
        <ul class="swatch-grid">
          <li v-for="item in coreColours" :key="item.token" class="swatch-card">
            <span class="swatch-chip" :style="{ background: `var(${item.token})` }" />
            <span class="swatch-name">{{ item.name }}</span>
            <code class="swatch-token">{{ item.token }}</code>
            <span class="swatch-value">{{ item.value }}</span>
            <span class="swatch-note">{{ item.note }}</span>
          </li>
        </ul>

        <h3 class="spec-subtitle">Accent &amp; support</h3>
        <ul class="swatch-grid">
          <li v-for="item in supportColours" :key="item.name" class="swatch-card">
            <span
              class="swatch-chip"
              :style="{
                background: item.token === '—' ? item.value : `var(${item.token})`,
              }"
            />
            <span class="swatch-name">{{ item.name }}</span>
            <code class="swatch-token">{{ item.token }}</code>
            <span class="swatch-value">{{ item.value }}</span>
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
          One UI family, one wordmark family, one code family. Sizes are even
          numbers only, 10px is the floor, and every size carries a fixed
          line-height so rows align across components.
        </p>
      </div>
      <div class="spec-body">
        <div class="family-grid">
          <article class="family-card">
            <p class="family-label">UI</p>
            <p class="family-sample">Aa</p>
            <code class="family-token">--font-ui</code>
            <p class="family-note">Inter Variable — everything except the wordmark and code.</p>
          </article>
          <article class="family-card">
            <p class="family-label">Display</p>
            <p class="family-sample is-serif">Aa</p>
            <code class="family-token">--font-serif</code>
            <p class="family-note">Instrument Serif — the “Forma.” wordmark only.</p>
          </article>
          <article class="family-card">
            <p class="family-label">Code</p>
            <p class="family-sample is-mono">Aa</p>
            <code class="family-token">--font-mono</code>
            <p class="family-note">System mono — SVG source in the preview and import pages.</p>
          </article>
        </div>

        <table class="type-table">
          <thead>
            <tr>
              <th scope="col">Sample</th>
              <th scope="col">Token</th>
              <th scope="col">px</th>
              <th scope="col">Weight</th>
              <th scope="col">Line</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in typeScale" :key="row.px + row.token">
              <td>
                <span
                  class="type-sample"
                  :class="{ 'is-serif': row.serif, 'is-mono': row.mono }"
                  :style="{
                    fontSize: `${row.px}px`,
                    fontWeight: row.weight,
                    lineHeight: `${row.line}px`,
                  }"
                >
                  {{ row.sample }}
                </span>
                <span class="type-use">{{ row.note }}</span>
              </td>
              <td><code>{{ row.token }}</code></td>
              <td>{{ row.px }}</td>
              <td>{{ row.weight }}</td>
              <td>{{ row.line }}</td>
            </tr>
          </tbody>
        </table>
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
            <code class="space-step">{{ item.step }}</code>
            <span class="space-bar" :style="{ width: `${Number(item.step) * 3}px` }" />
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
            <code class="radius-value">{{ item.value }}</code>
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
          One control height: 36px, with 14px text. Buttons are pills, fields are
          8px rounded, icons inside controls are 16px.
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
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>36px</dd></div>
            <div><dt>Padding</dt><dd>0 15px</dd></div>
            <div><dt>Radius</dt><dd>999px</dd></div>
            <div><dt>Text</dt><dd>14 / 500</dd></div>
            <div><dt>Icon</dt><dd>16px · gap 4</dd></div>
          </dl>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Fields</h3>
          <div class="field-row">
            <label class="demo-field">
              <span class="demo-label">Name</span>
              <input class="demo-input" value="arrow-left" />
            </label>
            <label class="demo-field">
              <span class="demo-label">Library</span>
              <select class="demo-input">
                <option>Custom</option>
              </select>
            </label>
            <label class="demo-field">
              <span class="demo-label">Paint</span>
              <span class="demo-segment">
                <button type="button" class="is-active">Stroke</button>
                <button type="button">Fill</button>
              </span>
            </label>
          </div>
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>36px</dd></div>
            <div><dt>Padding</dt><dd>0 7px 0 11px</dd></div>
            <div><dt>Radius</dt><dd>8px</dd></div>
            <div><dt>Text</dt><dd>14 / 400</dd></div>
            <div><dt>Label</dt><dd>12 / muted · gap 8</dd></div>
          </dl>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Search</h3>
          <div class="demo-search">
            <UiIcon name="Search" :size="16" :stroke-width="1.9" />
            <span class="demo-search-text">Search icons</span>
            <kbd class="demo-kbd">/</kbd>
          </div>
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>36px</dd></div>
            <div><dt>Radius</dt><dd>999px</dd></div>
            <div><dt>Icon</dt><dd>16px</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <!-- 06 Icons -->
    <section class="spec-section" aria-labelledby="spec-icons">
      <div class="spec-rail">
        <span class="spec-index">06</span>
        <h2 id="spec-icons" class="spec-title">Icons</h2>
        <p class="spec-note">
          One family: Lucide, 24×24 viewBox, 2px stroke, round caps. Size is set
          per context, never below 14px, and glyphs stay on whole pixels.
        </p>
      </div>
      <div class="spec-body">
        <ul class="icon-grid">
          <li v-for="item in iconSizes" :key="item.size" class="icon-card">
            <span class="icon-stage">
              <UiIcon name="Sparkles" :size="item.size" />
            </span>
            <code class="icon-size">{{ item.size }}px</code>
            <span class="icon-note">{{ item.note }}</span>
          </li>
        </ul>
        <dl class="spec-facts">
          <div><dt>Stroke</dt><dd>2px</dd></div>
          <div><dt>ViewBox</dt><dd>24 × 24</dd></div>
          <div><dt>Optical box</dt><dd>20 × 20</dd></div>
          <div><dt>Grid</dt><dd>24 cells / 12px</dd></div>
        </dl>
      </div>
    </section>

    <!-- 07 Components -->
    <section class="spec-section" aria-labelledby="spec-components">
      <div class="spec-rail">
        <span class="spec-index">07</span>
        <h2 id="spec-components" class="spec-title">Components</h2>
        <p class="spec-note">
          The pieces that carry the library: the tile, the category row, the
          colour swatch and the action row.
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
              :class="{ 'is-active': index === 1 }"
            >
              <UiIcon :name="index === 1 ? 'Search' : 'Home'" :size="24" />
            </span>
          </div>
          <dl class="spec-facts">
            <div><dt>Size</dt><dd>56 × 56</dd></div>
            <div><dt>Radius</dt><dd>12px</dd></div>
            <div><dt>Gap</dt><dd>8px</dd></div>
            <div><dt>Glyph</dt><dd>24px</dd></div>
            <div><dt>Active</dt><dd>1px accent</dd></div>
          </dl>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Category row</h3>
          <div class="demo-anchor">
            <span>Arrows</span>
            <span class="demo-count">214</span>
          </div>
          <div class="demo-anchor is-active">
            <span>All</span>
            <span class="demo-count">2,168</span>
          </div>
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>32px</dd></div>
            <div><dt>Text</dt><dd>14 / 400</dd></div>
            <div><dt>Count</dt><dd>10px tabular</dd></div>
            <div><dt>Active</dt><dd>accent text</dd></div>
          </dl>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Action row</h3>
          <div class="demo-actions">
            <span class="demo-action is-wide">
              <UiIcon name="Copy" :size="16" />
              <span>Copy</span>
            </span>
            <span class="demo-action"><UiIcon name="Sparkles" :size="16" /></span>
            <span class="demo-action"><UiIcon name="Download" :size="16" /></span>
            <span class="demo-action"><UiIcon name="Upload" :size="16" /></span>
          </div>
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>36px</dd></div>
            <div><dt>Circle</dt><dd>36 × 36</dd></div>
            <div><dt>Expanded</dt><dd>124px</dd></div>
            <div><dt>Gap</dt><dd>8px</dd></div>
          </dl>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Colour swatch</h3>
          <div class="swatch-row">
            <span class="demo-swatch" style="background: #1b1a16" />
            <span class="demo-swatch" style="background: #2d5bff" />
            <span class="demo-swatch" style="background: #8a5cf6" />
            <span class="demo-swatch" style="background: #ff5a36" />
            <span class="demo-swatch" style="background: #d8a33a" />
          </div>
          <dl class="spec-facts">
            <div><dt>Size</dt><dd>36 × 36</dd></div>
            <div><dt>Gap</dt><dd>8px</dd></div>
            <div><dt>Ring</dt><dd>1px line</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <!-- 08 Layout -->
    <section class="spec-section" aria-labelledby="spec-layout">
      <div class="spec-rail">
        <span class="spec-index">08</span>
        <h2 id="spec-layout" class="spec-title">Layout</h2>
        <p class="spec-note">
          The canvas is fixed width and never squeezes. Below 1416 the window
          scrolls sideways and the top bar follows, so the columns keep their
          proportions at any size.
        </p>
      </div>
      <div class="spec-body">
        <div class="layout-diagram">
          <div class="layout-bar">
            <span class="layout-block" style="flex: 280">
              280 <small>sidebar</small>
            </span>
            <span class="layout-block is-main" style="flex: 808">
              808 <small>library</small>
            </span>
            <span class="layout-block" style="flex: 280">
              280 <small>preview</small>
            </span>
          </div>
          <p class="layout-rule">
            Columns are separated by a 24px gutter plus a 24px rule band — 48px
            between each column's content edge.
          </p>
        </div>
        <dl class="spec-facts is-stacked">
          <div v-for="item in layoutSpec" :key="item.label">
            <dt>{{ item.label }}</dt>
            <dd>{{ item.value }}<span class="fact-note">{{ item.note }}</span></dd>
          </div>
        </dl>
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

.head-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 32px;
  margin: 8px 0 0;
}

.head-meta div {
  display: flex;
  gap: 6px;
  align-items: baseline;
}

.head-meta dt {
  color: var(--muted);
  font-size: var(--text-small);
}

.head-meta dd {
  margin: 0;
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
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

.swatch-token,
.swatch-value,
.radius-value,
.space-step,
.icon-size {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
}

.swatch-value {
  color: var(--ink);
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

.family-token {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
}

.family-note {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}

.type-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.type-table th {
  padding: 0 12px 8px 0;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: var(--text-caption);
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.type-table td {
  padding: 12px 12px 12px 0;
  border-bottom: 1px solid var(--line);
  font-size: var(--text-small);
  font-variant-numeric: tabular-nums;
  vertical-align: middle;
}

.type-table code {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: var(--text-caption);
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
  grid-template-columns: 32px 200px minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
}

.space-step {
  color: var(--ink);
  text-align: right;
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
  padding: 0 12px;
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
  border-color: transparent;
  background: transparent;
  color: var(--muted);
  font-weight: 400;
}

.spec-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 24px;
  margin: 4px 0 0;
  padding-top: 12px;
  border-top: 1px dashed var(--line);
}

.spec-facts div {
  display: flex;
  gap: 6px;
  align-items: baseline;
}

.spec-facts dt {
  color: var(--muted);
  font-size: var(--text-small);
}

.spec-facts dd {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
}

.spec-facts.is-stacked {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px 24px;
  border-top-style: solid;
}

.fact-note {
  display: block;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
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
  background: var(--paper);
  color: var(--ink);
  font: inherit;
  font-size: var(--text-body);
}

.demo-segment {
  display: grid;
  grid-template-columns: 1fr 1fr;
  height: 36px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper);
}

.demo-segment button {
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-family: inherit;
  font-size: var(--text-body);
  cursor: default;
}

.demo-segment button.is-active {
  background: var(--paper-card);
  box-shadow: 0 1px 2px rgba(27, 26, 22, 0.08);
  color: var(--ink);
}

.demo-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 320px;
  height: 36px;
  padding: 0 8px 0 12px;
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
  height: 72px;
  margin-bottom: 6px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.icon-size {
  color: var(--ink);
}

/* Components */

.tile-row,
.swatch-row {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.demo-tile {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.demo-tile.is-active {
  border-color: var(--accent);
}

.demo-anchor {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  color: var(--ink);
  font-size: var(--text-body);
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

.demo-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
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
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
  padding: 0 12px;
}

.demo-swatch {
  width: 36px;
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 50%;
}

/* Layout */

.layout-diagram {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.layout-bar {
  display: flex;
  gap: 8px;
  height: 72px;
}

.layout-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: 1px dashed var(--line-strong);
  border-radius: 8px;
  background: var(--paper-card);
  font-family: var(--font-mono);
  font-size: var(--text-small);
}

.layout-block small {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-caption);
}

.layout-block.is-main {
  border-style: solid;
  border-color: var(--accent);
}

.layout-rule {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}
</style>






