<script setup lang="ts">
import { ref } from 'vue'
import IconPreviewPanel from '@/components/IconPreviewPanel.vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'

const viewport = ref<HTMLElement | null>(null)
</script>

<template>
  <aside class="right-sidebar" aria-label="Selected icon preview">
    <div ref="viewport" class="right-sidebar__scroll scroll-viewport">
      <IconPreviewPanel />
    </div>
    <OverlayScrollbar :target="viewport" />
  </aside>
</template>

<style scoped>
/* Mirrors .left-sidebar: a pinned frame whose inner viewport carries the
   overlay thumb. Nothing here scrolls unless the column runs out of room. */
.right-sidebar {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.right-sidebar__scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 24px 0 24px var(--workspace-gutter);
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
