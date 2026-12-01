<script setup lang="ts">
import { RouterView } from 'vue-router'
import AppHeader from '@/components/AppHeader.vue'
import AppToast from '@/components/AppToast.vue'
import LeftSidebar from '@/components/LeftSidebar.vue'
import RightSidebar from '@/components/RightSidebar.vue'
</script>

<template>
  <div class="app-shell">
    <AppHeader />

    <div class="workspace">
      <LeftSidebar />
      <main class="library-main" aria-label="Icon library">
        <RouterView />
      </main>
      <RightSidebar />
    </div>

    <AppToast />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
}

.workspace {
  display: grid;
  grid-template-columns: 264px minmax(0, 1fr) 264px;
  align-items: start;
  width: 100%;
  max-width: 1680px;
  margin: 0 auto;
  padding: 0 24px 56px;
  gap: 32px;
}

.library-main {
  min-width: 0;
  padding-top: 20px;
}

@media (max-width: 1180px) {
  .workspace {
    grid-template-columns: 224px minmax(0, 1fr) 224px;
    padding: 0 18px 48px;
    gap: 22px;
  }
}

@media (max-width: 900px) {
  .workspace {
    grid-template-columns: minmax(0, 1fr);
    padding: 0 16px 48px;
    gap: 24px;
  }

  .library-main {
    padding-top: 16px;
  }
}
</style>
