<script setup lang="ts">
import IconPreviewPanel from '@/components/IconPreviewPanel.vue'
</script>

<template>
  <aside class="right-sidebar" aria-label="Selected icon preview">
    <IconPreviewPanel />
  </aside>
</template>

<style scoped>
/* Mirrors .left-sidebar: same width, padding, sticky offset and scroll model. */
.right-sidebar {
  position: sticky;
  top: 64px;
  display: flex;
  flex-direction: column;
  height: calc(100vh - 64px);
  padding: 24px 0;
  gap: 24px;
  overflow-y: auto;
  scrollbar-width: none;
}

.right-sidebar::-webkit-scrollbar {
  display: none;
}
</style>
