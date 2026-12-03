<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import IconTooltip from '@/components/IconTooltip.vue'
import LeftSidebar from '@/components/LeftSidebar.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'
import RightSidebar from '@/components/RightSidebar.vue'
import { installHoverTips } from '@/composables/hoverTip'
import { libraryScrollKey } from '@/composables/scrollTarget'

const route = useRoute()
/** The editor needs the full canvas: no filter column on non-library pages. */
const showSidebar = computed(() => route.name === 'library')

const libraryViewport = ref<HTMLElement | null>(null)
const guideViewport = ref<HTMLElement | null>(null)

provide(libraryScrollKey, () => libraryViewport.value)

/** Controls keep plain `title` attributes; route them through the shared plate. */
let disposeHoverTips: (() => void) | null = null

onMounted(() => {
  disposeHoverTips = installHoverTips()
})

onBeforeUnmount(() => {
  disposeHoverTips?.()
  disposeHoverTips = null
})
</script>

<template>
  <div class="app-shell">
    <!-- Fixed canvas: the page keeps its design width and scrolls sideways
         instead of squeezing the three columns when the window gets narrower. -->
    <div class="app-scroll">
      <div class="app-canvas">
        <AppHeader />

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
    
          <div v-else class="guide-frame">
            <div ref="guideViewport" class="workspace is-full scroll-viewport">
              <RouterView />
            </div>
            <OverlayScrollbar :target="guideViewport" />
          </div>
        </div>
      </div>
    </div>

    <IconTooltip />
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

/* Horizontal-only scroller around the fixed canvas; each column still owns its
   own vertical scroll, so the page never scrolls vertically as a whole. */
.app-scroll {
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
  /* Each side column owns its 24px gutter (the half of the 48px band next to
     it), so its scroll thumb can sit 4px off the divider instead of on top of
     the content. The middle track is fluid so a 1024px window still fits. */
  grid-template-columns:
    calc(var(--sidebar-width) + var(--workspace-gutter))
    minmax(0, 1fr)
    calc(var(--sidebar-width) + var(--workspace-gutter));
  grid-template-rows: minmax(0, 1fr);
  width: 100%;
  max-width: var(--workspace-max);
  height: 100%;
  margin: 0 auto;
  padding: 0 var(--workspace-padding);
  column-gap: 0;
  row-gap: 0;
}

/* Columns scroll inside the pinned frame, so none of them may grow the row. */
.workspace > * {
  min-height: 0;
}

.guide-frame {
  position: relative;
  height: 100%;
}

.workspace.is-full {
  width: 100%;
  max-width: var(--workspace-max);
  grid-template-columns: minmax(0, 1fr);
  overflow-y: auto;
  overscroll-behavior: contain;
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
  padding: 0 var(--workspace-gutter) 24px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
