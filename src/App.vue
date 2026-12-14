<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import AppToast from '@/components/AppToast.vue'
import IconTooltip from '@/components/IconTooltip.vue'
import LeftSidebar from '@/components/LeftSidebar.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import RightSidebar from '@/components/RightSidebar.vue'
import { installHoverTips } from '@/composables/hoverTip'
import { hideIconTooltip } from '@/composables/iconTooltip'
import { installSvgCapture } from '@/composables/svgCapture'
import { useImportStore } from '@/stores/import'
import { libraryScrollKey } from '@/composables/scrollTarget'

const route = useRoute()
const router = useRouter()
const importer = useImportStore()
/** The editor needs the full canvas: no filter column on non-library pages. */
const showSidebar = computed(() => route.name === 'library')

const libraryViewport = ref<HTMLElement | null>(null)
const pageViewport = ref<HTMLElement | null>(null)

provide(libraryScrollKey, () => libraryViewport.value)

/** Controls keep plain `title` attributes; route them through the shared plate. */
let disposeHoverTips: (() => void) | null = null
let disposeSvgCapture: (() => void) | null = null

/** A dropped or pasted SVG opens the review page with the draft already parsed. */
// A navigation must not leave a tooltip plate floating over the new page.
watch(() => route.fullPath, () => hideIconTooltip())

const acceptSvg = (text: string, fileName: string | null) => {
  importer.loadFromText(text, fileName)
  if (route.name !== 'import') void router.push({ name: 'import' })
}

/** Horizontal scroll of the fixed canvas; the header mirrors it so the bar's
    content stays above the same columns on windows narrower than the canvas. */
const scroller = ref<HTMLElement | null>(null)
const canvasShift = ref(0)

const syncCanvasShift = () => {
  canvasShift.value = scroller.value?.scrollLeft ?? 0
}

onMounted(() => {
  disposeHoverTips = installHoverTips()
  disposeSvgCapture = installSvgCapture(acceptSvg)
})

onBeforeUnmount(() => {
  disposeHoverTips?.()
  disposeHoverTips = null
  disposeSvgCapture?.()
  disposeSvgCapture = null
})
</script>

<template>
  <div class="app-shell">
    <!-- The bar is its own full-bleed row: its surface and hairline run edge to
         edge, while its content is pinned to the canvas width. Being a real row
         above the columns, nothing can ever scroll over the hairline. -->
    <AppHeader :style="{ '--canvas-shift': `${-canvasShift}px` }" />

    <!-- Fixed canvas: the page keeps its design width and scrolls sideways
         instead of squeezing the three columns when the window gets narrower.
         The header follows that scroll through --canvas-shift so it stays
         aligned with the columns. -->
    <div ref="scroller" class="app-scroll" @scroll="syncCanvasShift">
      <div class="app-canvas">
        <div class="workspace-frame">
          <div v-if="showSidebar" class="workspace">
            <LeftSidebar />
    
            <!-- Each column owns its scroll region; the page itself never scrolls. -->
            <main class="library-main" aria-label="Icon library">
              <div ref="libraryViewport" class="library-viewport scroll-viewport">
                <RouterView />
              </div>
              <OverlayScrollbar :target="libraryViewport" />
            </main>
    
            <RightSidebar />
          </div>
    
          <div v-else class="page-frame">
            <div ref="pageViewport" class="workspace is-full scroll-viewport">
              <RouterView />
            </div>
            <OverlayScrollbar :target="pageViewport" fixed />
          </div>
        </div>
      </div>
    </div>

    <IconTooltip />
    <AppToast />
  </div>
</template>

<style scoped>
.app-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

/* Horizontal-only scroller around the fixed canvas; each column still owns its
   own vertical scroll, so the page never scrolls vertically as a whole. */
.app-scroll {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
  scrollbar-color: rgba(27, 26, 22, 0.18) transparent;
}

.app-scroll::-webkit-scrollbar {
  height: 6px;
}

.app-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.app-scroll::-webkit-scrollbar-thumb {
  background: rgba(27, 26, 22, 0.16);
  border-radius: 3px;
}

.app-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(27, 26, 22, 0.3);
}

/* The design width is fixed: narrower windows scroll instead of squeezing the
   three columns, wider ones keep the canvas centered. */
.app-canvas {
  display: flex;
  flex-direction: column;
  width: var(--workspace-max);
  height: 100%;
  margin: 0 auto;
}

.workspace-frame {
  position: relative;
  flex: 1;
  min-height: 0;
}

.workspace {
  display: grid;
  /* Each side column owns its 24px gutter, all on the same level: the frame
     itself has no padding, and each column's own 24px inset is the only one.
     The middle track is fluid so a 1024px window still fits. */
  grid-template-columns:
    calc(var(--sidebar-width) + var(--workspace-divider))
    minmax(0, 1fr)
    calc(var(--sidebar-width) + var(--workspace-divider));
  grid-template-rows: minmax(0, 1fr);
  width: 100%;
  max-width: var(--workspace-max);
  height: 100%;
  margin: 0 auto;
  padding: 0;
  column-gap: 0;
  row-gap: 0;
}

/* Columns scroll inside the pinned frame, so none of them may grow the row. */
.workspace > * {
  min-height: 0;
}

.page-frame {
  position: relative;
  height: 100%;
}

.workspace.is-full {
  width: 100%;
  max-width: var(--workspace-max);
  grid-template-columns: minmax(0, 1fr);
  overflow-y: auto;
  overscroll-behavior: contain;
  /* Full pages manage their own insets: the editor columns carry their
     gutters, and the prose pages below re-add the prose inset themselves. */
  padding: 0;
}

/* The editor is a pinned three-column frame of its own: its columns scroll,
   not the page, exactly like the library home. */
.workspace.is-full > .icon-editor-page {
  align-self: stretch;
  min-height: 0;
}

.workspace.is-full > .import-page,
.workspace.is-full > .guide-page,
.workspace.is-full > .design-page,
.workspace.is-full > .skill-page {
  align-self: start;
  min-height: 100%;
  /* These pages used to inherit the workspace inset; keep the same measure
     now that the workspace frame itself is edge-to-edge. */
  padding: 0 var(--workspace-padding);
}

/* The divider sits on the middle column's edges, one hairline wide. */
.library-main {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
}

.library-main::before,
.library-main::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(27, 26, 22, 0.05);
  pointer-events: none;
}

.library-main::before {
  left: 0;
}

.library-main::after {
  right: 0;
}

.library-viewport {
  flex: 1;
  min-height: 0;
  /* One element owns the whole middle inset: top and sides together. */
  padding: 24px var(--workspace-gutter);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>


