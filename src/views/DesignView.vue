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
 * Living design spec. Everything on this page is rendered with the same tokens
 * and sizes the app itself uses, so it doubles as a regression check: if a
 * specimen here stops matching the product, one of the two has drifted.
 *
 * Keep it in step with `.dsh/skills/forma-design-system/SKILL.md` — the two are
 * the written and the drawn copy of the same rules.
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
    note: 'Hover on fields and cards',
  },
  { name: 'Ink', token: '--ink', value: '#1B1A16', note: 'Text and icon strokes' },
  { name: 'Muted', token: '--muted', value: '#807C71', note: 'Secondary text' },
  { name: 'Line', token: '--line', value: '#E3DDD1', note: 'Borders, dividers' },
  {
    name: 'Line strong',
    token: '--line-strong',
    value: '#CBC5B8',
    note: 'Hover borders, active rings',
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
    token: '--accent-press',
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
    note: 'Rows and menu hover',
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
    weight: '450',
    line: '16',
    sample: 'Small',
    note: 'Field labels, tags, anchors, sidebar meta',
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
    note: 'Library section titles',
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
    note: 'Review icon, empty states',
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
  { step: '2', note: 'Anchor row rhythm, swatch gap' },
  { step: '4', note: 'Icon ↔ label inside buttons' },
  { step: '6', note: 'Button icon gap, small stacks' },
  { step: '8', note: 'Grid gap, field stacks, control gap' },
  { step: '12', note: 'Panel inner padding, inline groups' },
  { step: '16', note: 'Preview meta block, field gaps' },
  { step: '24', note: 'Column padding, panel padding, page gaps' },
  { step: '32', note: 'Workspace gap, page sections' },
  { step: '48', note: 'Divider band, hero spacing' },
]

const radii = [
  { value: '6px', note: 'Inside a 8px frame: menu rows, chips, small swatches' },
  { value: '8px', note: 'Second level: inputs, preview frame, notices' },
  { value: '12px', note: 'Outer level: cards, panels, tiles' },
  { value: '999px', note: 'Pills, search, swatches' },
]

const iconSizes = [
  { size: 12, note: 'Check inside a colour swatch' },
  { size: 14, note: 'Clear button inside the search field' },
  { size: 16, note: 'Buttons, actions, controls, field +' },
  { size: 20, note: 'IconGlyph default, source menu caret' },
  { size: 24, note: 'Library tiles, drag glyphs' },
  { size: 96, note: 'Empty search, review diagrams' },
]

const layoutSpec = [
  { label: 'Canvas', value: '1416px', note: 'Fixed; the window scrolls sideways below this' },
  { label: 'Sidebar', value: '280px', note: '256 content + 24 gutter' },
  { label: 'Library', value: '808px', note: '12 × 56 + 11 × 8 + 24 × 2' },
  { label: 'Divider', value: '48px', note: '24 rule band + 24 gutter' },
  { label: 'Top bar', value: '65px', note: '64 row + 1 hairline, full-bleed' },
  { label: 'Grid', value: '12 × 56 / 8', note: 'Fixed columns / gap' },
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
        Colour, type, spacing, controls and layout the product actually ships —
        the icon library at home, the review page for new icons, and the pieces
        that carry both. Every specimen below is drawn with the live tokens:
        change a token and this page follows. Keep it honest — a spec that drifts
        is worse than none.
      </p>
      <dl class="head-meta">
        <div><dt>Version</dt><dd>0.2</dd></div>
        <div><dt>Updated</dt><dd>2026-12-08</dd></div>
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
            <p class="family-note">System mono — SVG source on the review page.</p>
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
          8px rounded, icons inside controls are 16px. A back or quiet action
          keeps the same pill and type without the fill.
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
            <div><dt>Quiet</dt><dd>same pill · no fill</dd></div>
          </dl>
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
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>36px</dd></div>
            <div><dt>Padding</dt><dd>0 7px 0 11px</dd></div>
            <div><dt>Radius</dt><dd>8px</dd></div>
            <div><dt>Text</dt><dd>14 / 450</dd></div>
            <div><dt>Label</dt><dd>12 / muted · gap 8</dd></div>
            <div><dt>Fill</dt><dd>--paper-card</dd></div>
            <div><dt>Menu</dt><dd>4px below · radius 8</dd></div>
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
            <div><dt>Width</dt><dd>256px</dd></div>
            <div><dt>Radius</dt><dd>999px</dd></div>
            <div><dt>Icon</dt><dd>16px · clear 14px</dd></div>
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
          per context — 24 on the tiles, full-bleed inside the preview frame — and
          glyphs stay on whole pixels.
        </p>
      </div>
      <div class="spec-body">
        <ul class="icon-grid">
          <li v-for="item in iconSizes" :key="item.size" class="icon-card">
            <span class="icon-stage" :class="{ 'is-tall': item.size >= 96 }">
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
          <div><dt>Grid</dt><dd>24 cells · 1px minor</dd></div>
        </dl>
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
          <dl class="spec-facts">
            <div><dt>Size</dt><dd>56 × 56</dd></div>
            <div><dt>Radius</dt><dd>12px</dd></div>
            <div><dt>Grid</dt><dd>12 cols · gap 8</dd></div>
            <div><dt>Glyph</dt><dd>24px default</dd></div>
            <div><dt>Edge</dt><dd>--paper-card → hover --line-strong</dd></div>
            <div><dt>Active</dt><dd>1px --accent</dd></div>
            <div><dt>New dot</dt><dd>4px · top/right 7</dd></div>
            <div><dt>Enter</dt><dd>420ms · stagger 8ms</dd></div>
          </dl>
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
          <dl class="spec-facts">
            <div><dt>Frame</dt><dd>256 × 256</dd></div>
            <div><dt>Radius</dt><dd>12px</dd></div>
            <div><dt>Lattice</dt><dd>24 cells</dd></div>
            <div><dt>Glyph</dt><dd>fills frame</dd></div>
            <div><dt>Name</dt><dd>20 / 500</dd></div>
            <div><dt>Tag</dt><dd>12 / muted</dd></div>
            <div><dt>Actions</dt><dd>1 × 124 + 3 × 36</dd></div>
            <div><dt>Default</dt><dd>Copy expanded</dd></div>
          </dl>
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
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>32px</dd></div>
            <div><dt>Text</dt><dd>12 / 450</dd></div>
            <div><dt>Count</dt><dd>10 / 450 tabular</dd></div>
            <div><dt>Active</dt><dd>accent text</dd></div>
            <div><dt>Hover</dt><dd>--hover-fill · pad 8</dd></div>
          </dl>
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
          <dl class="spec-facts">
            <div><dt>Height</dt><dd>36px</dd></div>
            <div><dt>Circle</dt><dd>36 × 36</dd></div>
            <div><dt>Expanded</dt><dd>124px</dd></div>
            <div><dt>Gap</dt><dd>8px</dd></div>
            <div><dt>Trigger</dt><dd>hover / focus</dd></div>
          </dl>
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
          <dl class="spec-facts">
            <div><dt>Size</dt><dd>36 × 36</dd></div>
            <div><dt>Fill</dt><dd>24 × 24</dd></div>
            <div><dt>Gap</dt><dd>8px</dd></div>
            <div><dt>Active</dt><dd>1px --line-strong</dd></div>
          </dl>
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
          <dl class="spec-facts">
            <div><dt>Border</dt><dd>1px dashed --line-strong</dd></div>
            <div><dt>Radius</dt><dd>8px</dd></div>
            <div><dt>Min height</dt><dd>430px · demo scaled</dd></div>
            <div><dt>Button</dt><dd>34px · pill</dd></div>
          </dl>
        </div>

        <div class="spec-block">
          <h3 class="spec-subtitle">Empty search</h3>
          <div class="demo-no-results">
            <UiIcon name="Bird" :size="96" :stroke-width="1" />
            <span class="demo-no-results-title">No results for “arrow”</span>
            <span class="demo-no-results-note">This little bird couldn’t find it either.</span>
            <span class="demo-no-results-action">Clear search &amp; try again</span>
          </div>
          <dl class="spec-facts">
            <div><dt>Glyph</dt><dd>96 · stroke 1</dd></div>
            <div><dt>Title</dt><dd>24 / 500</dd></div>
            <div><dt>Note</dt><dd>14 / muted</dd></div>
            <div><dt>Action</dt><dd>36 accent pill</dd></div>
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
        <div class="topbar-demo">
          <span class="topbar-brand">Forma<i>.</i></span>
          <span class="topbar-nav">
            <span class="is-active">Icons</span>
            <span>Design</span>
            <span>Skill</span>
            <span>Games</span>
            <span class="is-planned">Resource</span>
          </span>
          <span class="topbar-search">
            <UiIcon name="Search" :size="16" />
            <span>Search icons</span>
            <kbd>/</kbd>
          </span>
        </div>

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
            between each column's content edge. The library is always 12 × 56
            tiles with an 8px gap; a narrower window scrolls sideways instead of
            re-flowing the grid.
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

    <!-- 09 Review icon -->
    <section class="spec-section" aria-labelledby="spec-review">
      <div class="spec-rail">
        <span class="spec-index">09</span>
        <h2 id="spec-review" class="spec-title">Review icon</h2>
        <p class="spec-note">
          One full-width review surface for every import path. A 386px form card
          on the left, the SVG source on the right, and the same 24-cell frame
          the library uses.
        </p>
      </div>
      <div class="spec-body">
        <div class="review-demo">
          <div class="review-form">
            <div class="review-frame">
              <IconLattice :cells="24" />
              <UiIcon name="Home" :size="96" />
            </div>
            <span class="review-field"></span>
            <span class="review-field"></span>
            <span class="review-field"></span>
            <span class="review-actions">
              <span></span>
              <span></span>
            </span>
          </div>
          <div class="review-code">
            <span class="review-code-line is-wide" />
            <span class="review-code-line" />
            <span class="review-code-line is-short" />
            <span class="review-code-line" />
            <span class="review-code-line is-mid" />
          </div>
        </div>
        <dl class="spec-facts is-stacked">
          <div><dt>Page</dt><dd>padding 24 0 · gap 24</dd></div>
          <div><dt>Columns</dt><dd>386 + 1fr · gap 24</dd></div>
          <div><dt>Panel</dt><dd>padding 24 · radius 12</dd></div>
          <div><dt>Preview</dt><dd>336 content · 8 padding · radius 8</dd></div>
          <div><dt>Fields</dt><dd>36 high · radius 8 · gap 16</dd></div>
          <div><dt>Actions</dt><dd>2 × 36 pill · gap 8</dd></div>
          <div><dt>Code</dt><dd>mono 14 · line 1.65</dd></div>
          <div><dt>Keys</dt><dd>Esc cancel · ⌘↵ save</dd></div>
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
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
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

.topbar-demo {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  height: 65px;
  margin-bottom: 16px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.topbar-brand {
  justify-self: start;
  font-family: var(--font-serif);
  font-size: 22px;
  font-style: italic;
}

.topbar-brand i {
  color: var(--accent);
  font-style: normal;
}

.topbar-nav {
  display: flex;
  align-self: stretch;
  justify-self: center;
  color: var(--muted);
  font-size: var(--text-body);
  font-weight: 500;
}

.topbar-nav span {
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
}

.topbar-nav .is-active {
  color: var(--ink);
}

.topbar-nav .is-planned {
  color: var(--line-strong);
}

.topbar-search {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-self: end;
  width: 256px;
  height: 36px;
  padding: 0 7px 0 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--muted);
  font-size: var(--text-body);
}

.topbar-search span {
  flex: 1;
}

.topbar-search kbd {
  padding: 0 5px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font-family: var(--font-ui);
  font-size: var(--text-caption);
  line-height: 16px;
}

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

/* Review icon */

.review-demo {
  display: grid;
  grid-template-columns: 386px minmax(0, 1fr);
  gap: 24px;
  margin-bottom: 16px;
}

.review-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.review-frame {
  position: relative;
  display: grid;
  aspect-ratio: 1;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
}

.review-frame > :deep(svg:not(.lattice)) {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
}

.review-field {
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper);
}

.review-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.review-actions span {
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
}

.review-actions span:last-child {
  border-color: var(--accent);
  background: var(--accent);
}

.review-code {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.review-code-line {
  height: 8px;
  width: 52%;
  border-radius: 2px;
  background: var(--line);
}

.review-code-line.is-wide {
  width: 78%;
}

.review-code-line.is-mid {
  width: 64%;
}

.review-code-line.is-short {
  width: 34%;
}

@media (max-width: 900px) {
  .review-demo {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
