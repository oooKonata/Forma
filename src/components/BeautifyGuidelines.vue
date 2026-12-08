<script setup lang="ts">
/**
 * The handbook, in the app: Lucide's published design principles and
 * specification, mirrored with the illustrations from the docs repository.
 * https://lucide.dev/contribute/icons/design-principles
 * https://lucide.dev/contribute/icons/specification
 */

type Principle = {
  index: string
  title: string
  body: string
  rule: string
  do: { src: string; alt: string; caption: string }
  dont: { src: string; alt: string; caption: string }
}

const image = (name: string) => `/beautify/${name}.svg`

const principles: Principle[] = [
  {
    index: '01',
    title: 'The 24 × 24 canvas',
    body: 'Every icon is designed on a 24 by 24 canvas. The squares of the grid are the basic unit; using whole or half units keeps the artwork crisp when it is rasterised.',
    rule: 'Draw on the 24 grid — not on a larger artboard scaled down later.',
    do: {
      src: image('24px-24px'),
      alt: 'A house drawn inside a 24 by 24 grid',
      caption: '24 × 24 canvas',
    },
    dont: {
      src: image('24px-24px-violation'),
      alt: 'A house drawing extending past the 24 by 24 grid',
      caption: 'Artwork outside the canvas',
    },
  },
  {
    index: '02',
    title: '1px padding',
    body: 'Keep at least one unit of clear space on all four sides. A 2px stroke is 1px wide on each side of a coordinate, so points must stay between 1 and 23 for the ink to stay inside the canvas.',
    rule: 'All artwork sits inside 1–23 on both axes.',
    do: {
      src: image('1px-padding'),
      alt: 'Icon with a margin around the artwork',
      caption: 'Safe zone respected',
    },
    dont: {
      src: image('1px-padding-violation'),
      alt: 'Icon touching and crossing the canvas edge',
      caption: 'Ink on the edge',
    },
  },
  {
    index: '03',
    title: '2px strokes',
    body: 'Icons are drawn with a 2px stroke at 24px. The stroke is the primary weight of a Lucide icon; changing it per icon makes a set look uneven.',
    rule: 'Use a 2px stroke, with the path centred on the coordinate.',
    do: {
      src: image('2px-stroke'),
      alt: 'Shapes drawn with a 2px stroke',
      caption: '2px stroke',
    },
    dont: {
      src: image('2px-stroke-violation'),
      alt: 'Shapes drawn with inconsistent, heavier strokes',
      caption: 'Heavier or mixed strokes',
    },
  },
  {
    index: '04',
    title: 'Round joins',
    body: 'Corners where two stroke segments meet are rounded. Sharp joins collect ink at the corner and read heavier than the rest of the line.',
    rule: 'stroke-linejoin="round" on every shape.',
    do: {
      src: image('round-joints'),
      alt: 'A corner drawn with a rounded join',
      caption: 'Round join',
    },
    dont: {
      src: image('round-joints-violation'),
      alt: 'A corner drawn with a sharp miter join',
      caption: 'Miter join',
    },
  },
  {
    index: '05',
    title: 'Round caps',
    body: 'Open line ends are rounded. Round caps make the icon feel softer and stop lines from looking cut off at odd angles.',
    rule: 'stroke-linecap="round" on every open path.',
    do: {
      src: image('round-caps'),
      alt: 'Line ends drawn with round caps',
      caption: 'Round caps',
    },
    dont: {
      src: image('round-caps-violation'),
      alt: 'Line ends drawn with blunt caps',
      caption: 'Blunt caps',
    },
  },
  {
    index: '06',
    title: 'Centered strokes',
    body: 'Paths run through the middle of the stroke, so half of the 2px weight sits on either side of the coordinate. Placing the path on the outside of a shape makes it larger than its neighbours.',
    rule: 'The coordinate is the centre line — not the inner or outer edge.',
    do: {
      src: image('centered-strokes'),
      alt: 'Circles whose strokes are centred on their outline',
      caption: 'Centred on the path',
    },
    dont: {
      src: image('centered-strokes-violation'),
      alt: 'Circles whose strokes sit outside their outline',
      caption: 'Stroke pushed outside',
    },
  },
  {
    index: '07',
    title: 'Consistent corner radii',
    body: 'Rounded corners follow a small scale: 2px for shapes 8px and larger, 1px for smaller shapes, and 2.41px for a diagonal 90° corner. Sharp corners are fine where several lines meet.',
    rule: '2px (≥8px shape) · 1px (smaller) · 2.41px (diagonal).',
    do: {
      src: image('border-radius-correct'),
      alt: 'Shapes with matching rounded corners',
      caption: 'Radii from the scale',
    },
    dont: {
      src: image('border-radius-violation'),
      alt: 'Shapes with mismatched corner radii',
      caption: 'Arbitrary radii',
    },
  },
  {
    index: '08',
    title: '2px spacing',
    body: 'Distinct elements need at least 2px of space between them, and the gap inside a shape should also be 2px. At 24px, anything tighter closes up and the icon turns into a blob.',
    rule: 'Two units between separate elements and inside shapes.',
    do: {
      src: image('2px-element-spacing'),
      alt: 'Two shapes separated by 2px',
      caption: '2px apart',
    },
    dont: {
      src: image('1px-element-spacing'),
      alt: 'Two shapes separated by 1px',
      caption: '1px apart',
    },
  },
  {
    index: '09',
    title: 'Consistent visual weight',
    body: 'An icon should feel as heavy as the reference circle and square. Compare against them in the editor: too much ink draws the eye, too little makes the icon disappear.',
    rule: 'Match the weight of the circle and square references.',
    do: {
      src: image('visual-weight-consistent'),
      alt: 'An icon matching the weight of the reference shapes',
      caption: 'Balanced',
    },
    dont: {
      src: image('visual-weight-uneven'),
      alt: 'An icon heavier than the reference shapes',
      caption: 'Too heavy',
    },
  },
  {
    index: '10',
    title: 'Visually centered',
    body: 'Brute-force geometric centring often looks off, because the eye weighs shapes differently. Nudge oddly shaped artwork until it reads as centred; symmetrical shapes can use the geometric centre.',
    rule: 'Optical centre first, mathematical centre second.',
    do: {
      src: image('visually-centered-do'),
      alt: 'Asymmetric shape placed on the optical centre',
      caption: 'Reads centred',
    },
    dont: {
      src: image('visually-centered-dont'),
      alt: 'Asymmetric shape pinned to the geometric centre and looking low',
      caption: 'Looks off-centre',
    },
  },
  {
    index: '11',
    title: 'Low density',
    body: 'Keep icons reduced to the elements that carry the meaning. Extra details vanish at small sizes and make neighbouring icons look noisy.',
    rule: 'The simplest drawing that still reads at 24px.',
    do: {
      src: image('density-optimal'),
      alt: 'A simple icon with few details',
      caption: 'Simple',
    },
    dont: {
      src: image('density-too-dense'),
      alt: 'A busy icon with many small details',
      caption: 'Crowded',
    },
  },
  {
    index: '12',
    title: 'Smooth, simple curves',
    body: 'Prefer arcs and quadratic curves; they are easier to keep even. When you use a cubic, line the handles up with the direction of the curve so it does not kink.',
    rule: 'Few control points, aligned handles, no wobble.',
    do: {
      src: image('curvature-smooth'),
      alt: 'An even curve drawn with aligned handles',
      caption: 'Even curvature',
    },
    dont: {
      src: image('curvature-uneven'),
      alt: 'A curve that changes direction abruptly',
      caption: 'Kinked curve',
    },
  },
  {
    index: '13',
    title: 'Pixel alignment',
    body: 'Points on whole or half units render cleanly when the icon is rasterised. Fractions of a pixel produce grey, blurred edges at 24px.',
    rule: 'Snap points to 0.5 — whole units where possible.',
    do: {
      src: image('pixel-perfection-ideal'),
      alt: 'Geometry aligned to the pixel grid',
      caption: 'Aligned',
    },
    dont: {
      src: image('pixel-perfection-bad'),
      alt: 'Geometry sitting on fractional pixels',
      caption: 'Off the grid',
    },
  },
  {
    index: '14',
    title: 'Reuse established shapes',
    body: 'Circles, squares, corner arcs and 45° diagonals already exist across the set. Reusing them keeps icons consistent and makes the family feel designed together.',
    rule: 'Build from the shared geometry before inventing new shapes.',
    do: {
      src: image('established-shapes-base-do'),
      alt: 'A house built from established base shapes',
      caption: 'Shared geometry',
    },
    dont: {
      src: image('established-shapes-base-dont'),
      alt: 'A house built from bespoke shapes',
      caption: 'One-off shapes',
    },
  },
]

type SpecRow = {
  topic: string
  requirement: string
  strength: 'Must' | 'Should'
}

const specification: SpecRow[] = [
  { topic: 'Canvas', requirement: '24 × 24 square; no artwork outside the canvas.', strength: 'Must' },
  { topic: 'Safe zone', requirement: 'At least 1px of clear space on every side (coordinates 1–23).', strength: 'Must' },
  { topic: 'Stroke', requirement: '2px stroke, centred on the path.', strength: 'Must' },
  { topic: 'Joins', requirement: 'Round joins and round caps.', strength: 'Must' },
  { topic: 'Corners', requirement: '2px radius for shapes ≥8px, 1px below that, 2.41px for diagonal 90°.', strength: 'Must' },
  { topic: 'Spacing', requirement: '2px between distinct elements and inside shapes; no abrupt cuts.', strength: 'Must' },
  { topic: 'Weight', requirement: 'Visual weight matches the circle and square references.', strength: 'Must' },
  { topic: 'Alignment', requirement: 'Visually centred; symmetrical shapes use the geometric centre.', strength: 'Must' },
  { topic: 'Density', requirement: 'Reduced to the simplest form that still reads at 24px.', strength: 'Should' },
  { topic: 'Curves', requirement: 'Smooth and simple; prefer arcs and quadratic curves, align cubic handles.', strength: 'Should' },
  { topic: 'Pixel grid', requirement: 'Points on whole or half units.', strength: 'Should' },
  { topic: 'Shared geometry', requirement: 'Reuse circles, squares, arcs and diagonals across icons.', strength: 'Must' },
]
</script>

<template>
  <section class="guidelines" aria-labelledby="guidelines-title">
    <header class="guidelines-head">
      <div>
        <p class="guidelines-eyebrow">Lucide handbook</p>
        <h2 id="guidelines-title" class="guidelines-title">Design principles</h2>
        <p class="guidelines-lede">
          The rules the Lucide set is drawn by, mirrored from the project's
          handbook: fourteen principles, each with a do and a don't, followed by
          the specification every new icon is checked against.
        </p>
      </div>
      <a
        class="guidelines-link"
        href="https://lucide.dev/contribute/icons/design-principles"
        target="_blank"
        rel="noreferrer noopener"
      >
        lucide.dev/contribute
      </a>
    </header>

    <ol class="principle-grid">
      <li v-for="principle in principles" :key="principle.index" class="principle">
        <div class="principle-copy">
          <span class="principle-index">{{ principle.index }}</span>
          <h3 class="principle-title">{{ principle.title }}</h3>
          <p class="principle-body">{{ principle.body }}</p>
          <p class="principle-rule">{{ principle.rule }}</p>
        </div>

        <div class="principle-media">
          <figure class="example">
            <img :src="principle.do.src" :alt="principle.do.alt" loading="lazy" />
            <figcaption><span class="tick" aria-hidden="true"></span>{{ principle.do.caption }}</figcaption>
          </figure>
          <figure class="example is-dont">
            <img :src="principle.dont.src" :alt="principle.dont.alt" loading="lazy" />
            <figcaption><span class="cross" aria-hidden="true"></span>{{ principle.dont.caption }}</figcaption>
          </figure>
        </div>
      </li>
    </ol>

    <section class="spec" aria-labelledby="spec-title">
      <header class="spec-head">
        <p class="guidelines-eyebrow">Checklist</p>
        <h2 id="spec-title" class="guidelines-title">Specification</h2>
        <p class="guidelines-lede">
          Requirements for a new icon. "Must" blocks a contribution; "Should"
          is the target for a good one.
        </p>
      </header>

      <table class="spec-table">
        <thead>
          <tr>
            <th scope="col">Topic</th>
            <th scope="col">Requirement</th>
            <th scope="col">Weight</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in specification" :key="row.topic">
            <th scope="row">{{ row.topic }}</th>
            <td>{{ row.requirement }}</td>
            <td><span class="spec-badge" :class="`is-${row.strength.toLowerCase()}`">{{ row.strength }}</span></td>
          </tr>
        </tbody>
      </table>
    </section>

    <footer class="guidelines-foot">
      <p>
        Content and illustrations from the
        <a href="https://lucide.dev/contribute/icons/design-principles" target="_blank" rel="noreferrer noopener">Lucide design principles</a>
        and
        <a href="https://lucide.dev/contribute/icons/specification" target="_blank" rel="noreferrer noopener">icon specification</a>,
        published under the ISC licence.
      </p>
    </footer>
  </section>
</template>

<style scoped>
.guidelines {
  display: flex;
  flex-direction: column;
  gap: 32px;
  width: 100%;
  padding-top: 8px;
}

.guidelines-head,
.spec-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 32px;
}

.guidelines-eyebrow {
  margin: 0 0 8px;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.guidelines-title {
  margin: 0;
  font-size: 24px;
  font-weight: 550;
  letter-spacing: -0.01em;
}

.guidelines-lede {
  max-width: 560px;
  margin: 6px 0 0;
  color: var(--muted);
  font-size: var(--text-body);
  line-height: 1.55;
}

.guidelines-link {
  flex: 0 0 auto;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 11px;
  text-decoration: none;
  transition: border-color 140ms ease, color 140ms ease;
}

.guidelines-link:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.principle-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.principle {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.principle-copy {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.principle-index {
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
}

.principle-title {
  margin: 0;
  font-size: 16px;
  font-weight: 550;
  letter-spacing: -0.005em;
}

.principle-body {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.55;
}

.principle-rule {
  margin: 2px 0 0;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.5;
  color: var(--ink);
}

.principle-media {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: auto;
}

.example {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper);
}

.example img {
  width: 100%;
  height: 124px;
  object-fit: contain;
}

/* The pixel-alignment figures are drawn in near-white hairlines. */
.example img[src*='pixel-perfection'] {
  filter: brightness(0.38) saturate(1.2);
}

.example figcaption {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.3;
}

.tick,
.cross {
  position: relative;
  width: 12px;
  height: 12px;
  border: 1px solid var(--line-strong);
  border-radius: 50%;
  flex: 0 0 auto;
}

.tick::after {
  position: absolute;
  top: 3px;
  left: 3.5px;
  width: 4px;
  height: 2px;
  border-bottom: 1.2px solid var(--ink);
  border-left: 1.2px solid var(--ink);
  content: '';
  transform: rotate(-45deg);
}

.cross::after,
.cross::before {
  position: absolute;
  top: 5px;
  left: 2.5px;
  width: 5px;
  height: 1px;
  background: var(--muted);
  content: '';
}

.cross::after {
  transform: rotate(45deg);
}

.cross::before {
  transform: rotate(-45deg);
}

.is-dont img {
  opacity: 0.85;
}

.spec {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.spec-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-small);
}

.spec-table th,
.spec-table td {
  padding: 10px 12px;
  border-top: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}

.spec-table thead th {
  border-top: 0;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.spec-table tbody th {
  width: 132px;
  color: var(--ink);
  font-weight: 500;
  white-space: nowrap;
}

.spec-table td {
  color: var(--muted);
  line-height: 1.5;
}

.spec-table tr:last-child th,
.spec-table tr:last-child td {
  border-bottom: 1px solid var(--line);
}

.spec-badge {
  display: inline-block;
  padding: 1px 7px;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 16px;
}

.spec-badge.is-must {
  border-color: var(--ink);
  color: var(--ink);
}

.guidelines-foot p {
  margin: 0;
  color: var(--muted);
  font-size: var(--text-small);
  line-height: 1.5;
}

.guidelines-foot a {
  color: var(--ink);
  text-underline-offset: 2px;
}

@media (max-width: 1100px) {
  .principle-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .guidelines-head,
  .spec-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .spec-table tbody th {
    width: 96px;
    white-space: normal;
  }
}
</style>
