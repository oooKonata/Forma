<script setup lang="ts">
import { ref } from 'vue'
import OverlayScrollbar from '@/components/OverlayScrollbar.vue'

defineProps<{ code: string }>()

const codeScroll = ref<HTMLElement | null>(null)
</script>

<template>
  <div class="code-panel">
    <pre ref="codeScroll" class="code-scroll scroll-viewport"><code>{{ code }}</code></pre>
    <OverlayScrollbar :target="codeScroll" />
  </div>
</template>

<style scoped>
/* Shared shell for "this is the markup you will get": the preview column and
   the import review page both show the exact string the copy button hands out. */
.code-panel {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: var(--code-min-height, 256px);
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.code-scroll {
  flex: 1;
  margin: 0;
  padding: 12px;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: var(--code-font-size, 11px);
  line-height: 1.65;
  tab-size: 2;
  overscroll-behavior: contain;
}

.code-scroll code {
  display: block;
  color: var(--muted);
  /* Code reads in a monospace stack: VSCode's Windows default (Consolas),
     macOS default (SF Mono / Menlo) and Microsoft's Cascadia. */
  font-family: var(--font-mono);
  font-size: var(--code-font-size, 11px);
  line-height: 1.65;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>


