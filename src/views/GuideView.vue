<script setup lang="ts">
import BeautifyGuidelines from '@/components/BeautifyGuidelines.vue'
</script>

<template>
  <section class="guide-page" aria-label="Guide">
    <BeautifyGuidelines />
  </section>
</template>

<style scoped>
.guide-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 24px 0 64px;
}
</style>
