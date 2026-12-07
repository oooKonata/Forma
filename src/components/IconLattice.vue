<script setup lang="ts">
withDefaults(defineProps<{ cells?: number }>(), { cells: 24 })
</script>

<template>
  <svg
    class="lattice"
    :viewBox="`0 0 ${cells} ${cells}`"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <line
      v-for="step in cells - 1"
      :key="`v-${step}`"
      :x1="step"
      y1="0"
      :x2="step"
      :y2="cells"
    />
    <line
      v-for="step in cells - 1"
      :key="`h-${step}`"
      x1="0"
      :y1="step"
      :x2="cells"
      :y2="step"
    />
  </svg>
</template>

<style scoped>
/* The 24-cell guide used behind every icon frame. It sits inside the border so
   no line ever lands on the frame itself. */
.lattice {
  position: absolute;
  inset: 0;
  z-index: 0;
  color: rgba(27, 26, 22, 0.08);
  pointer-events: none;
}

.lattice line {
  stroke: currentColor;
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
</style>
