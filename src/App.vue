<script setup lang="ts">
import { RouterView } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import IconTooltip from '@/components/IconTooltip.vue'
import LeftSidebar from '@/components/LeftSidebar.vue'
import { useOverlayScrollbar } from '@/composables/useOverlayScrollbar'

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

    <div class="workspace">
      <LeftSidebar />
      <main class="library-main" aria-label="Icon library">
        <RouterView />
      </main>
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
  overflow-x: clip;
}

.workspace {
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  align-items: start;
  width: 100%;
  max-width: var(--workspace-max);
  margin: 0 auto;
  padding: 0 var(--workspace-padding);
  gap: var(--workspace-gap);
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
