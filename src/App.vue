<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import IconTooltip from '@/components/IconTooltip.vue'
import LeftSidebar from '@/components/LeftSidebar.vue'
import RightSidebar from '@/components/RightSidebar.vue'
import { useOverlayScrollbar } from '@/composables/useOverlayScrollbar'

const route = useRoute()
/** The editor needs the full canvas: no filter column on non-library pages. */
const showSidebar = computed(() => route.name === 'library')

const {
  thumbTop,
  thumbHeight,
  visible: scrollbarVisible,
  startDrag,
  onEnter,
  onLeave,
} = useOverlayScrollbar(() => window)
</script>

<template>
  <div class="app-shell">
    <AppHeader />

    <div class="workspace" :class="{ 'is-full': !showSidebar }">
      <LeftSidebar v-if="showSidebar" />
      <div v-if="showSidebar" class="workspace-rule" aria-hidden="true" />
      <main class="library-main" aria-label="Icon library">
        <RouterView />
      </main>
      <div v-if="showSidebar" class="workspace-rule" aria-hidden="true" />
      <RightSidebar v-if="showSidebar" />
    </div>

    <div
      class="page-scrollbar"
      :class="{ 'is-visible': scrollbarVisible }"
      aria-hidden="true"
      @pointerenter="onEnter"
      @pointerleave="onLeave"
    >
      <div
        class="page-scrollbar-thumb"
        :style="{ top: `${thumbTop}px`, height: `${thumbHeight}px` }"
        @pointerdown="startDrag"
      />
    </div>

    <IconTooltip />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
}

.workspace {
  display: grid;
  /* sidebar · rule band · grid; the band itself carries the 48px gap. */
  grid-template-columns:
    var(--sidebar-width) var(--workspace-divider) var(--library-width)
    var(--workspace-divider) var(--sidebar-width);
  align-items: start;
  /* Fixed: below the 版心 the page scrolls instead of squeezing the grid. */
  width: var(--workspace-max);
  margin: 0 auto;
  padding: 0 var(--workspace-padding);
  row-gap: var(--workspace-gap);
  column-gap: 0;
}

.workspace.is-full {
  width: 100%;
  max-width: var(--workspace-max);
  grid-template-columns: minmax(0, 1fr);
}

/* Vertical rule, centred in the band so it sits 24px off the sidebar. */
.workspace-rule {
  position: relative;
  align-self: stretch;
}

.workspace-rule::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 50%;
  width: 1px;
  background: rgba(27, 26, 22, 0.05);
}

/* The page scrolls; the sidebar keeps its own fixed height. */
.library-main {
  min-width: 0;
  padding: 0 0 24px;
}

/* Overlay scrollbar: floats above the page, never takes layout width. */
.page-scrollbar {
  position: fixed;
  top: 0;
  right: 2px;
  bottom: 0;
  z-index: 70;
  width: 8px;
  opacity: 0;
  transition: opacity 180ms ease;
}

.page-scrollbar.is-visible {
  opacity: 1;
}

.page-scrollbar-thumb {
  position: absolute;
  right: 2px;
  width: 4px;
  border-radius: 999px;
  background: rgba(27, 26, 22, 0.18);
  cursor: default;
  transition: background-color 150ms ease;
}

.page-scrollbar-thumb:hover {
  background: rgba(27, 26, 22, 0.3);
}
</style>

