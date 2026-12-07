<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import UiIcon from '@/components/UiIcon.vue'

const props = defineProps<{ query: string }>()
const emit = defineEmits<{ clear: [] }>()

/**
 * Lucide's empty state, mirrored: one animal per visit, and it turns to face
 * whichever side of the icon the pointer is on (`rotateY(180deg)` on the left).
 */
type Placeholder = { icon: string; message: string }

const PLACEHOLDERS: Placeholder[] = [
  {
    icon: 'Bird',
    message:
      "We've looked for this icon for a bird's eye view, but could not find it.",
  },
  {
    icon: 'Squirrel',
    message: 'We checked every tree. Only acorns, no results.',
  },
  {
    icon: 'Rabbit',
    message:
      "You've gone too deep into the rabbit hole — this icon doesn't exist.",
  },
  {
    icon: 'Fish',
    message: 'This icon seems to have slipped through the net.',
  },
  {
    icon: 'Turtle',
    message:
      "This icon might exist in the future… but it hasn't arrived yet.",
  },
  {
    icon: 'Rat',
    message: "Rats! This icon seems to have slipped through the cracks.",
  },

]

const LAST_KEY = 'forma.emptyCritter'

const pick = (): Placeholder => {
  const previous = sessionStorage.getItem(LAST_KEY)
  const pool = PLACEHOLDERS.filter((item) => item.icon !== previous)
  const next = pool[Math.floor(Math.random() * pool.length)] ?? PLACEHOLDERS[0]

  sessionStorage.setItem(LAST_KEY, next.icon)
  return next
}

const placeholder = pick()
const iconBox = ref<HTMLElement | null>(null)
const flipped = ref(false)

const title = computed(() => `No results for “${props.query}”`)


const trackPointer = (event: MouseEvent) => {
  const box = iconBox.value
  if (!box) return

  const rect = box.getBoundingClientRect()
  flipped.value = event.clientX < rect.left + rect.width / 2
}

onMounted(() => window.addEventListener('mousemove', trackPointer, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('mousemove', trackPointer))
</script>

<template>
  <div class="no-results" role="status" :aria-label="title">
    <span ref="iconBox" class="placeholder-box" aria-hidden="true">
      <UiIcon
        class="placeholder-icon"
        :class="{ 'is-flipped': flipped }"
        :name="placeholder.icon"
        :size="96"
        :stroke-width="1"
      />
    </span>

    <h2 class="no-results-title">{{ title }}</h2>
    <p class="no-results-message">{{ placeholder.message }}</p>

    <div class="no-results-actions">
      <button type="button" class="clear-button" @click="emit('clear')">
        Clear search &amp; try again
      </button>
    </div>
  </div>
</template>

<style scoped>
.no-results {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 520px;
  padding: 48px 24px;
  text-align: center;
}

.placeholder-box {
  display: block;
  width: 96px;
  height: 96px;
}

.placeholder-icon {
  display: block;
  width: 96px;
  height: 96px;
  color: var(--ink);
  transform: rotateY(0deg);
}

.placeholder-icon.is-flipped {
  transform: rotateY(180deg);
}

.no-results-title {
  margin: 24px 0 0;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 24px;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: -0.01em;
  text-wrap: balance;
}

.no-results-message {
  max-width: 560px;
  margin: 8px 0 0;
  color: var(--muted);
  font-size: var(--text-body);
  line-height: 1.5;
  text-wrap: balance;
}

.no-results-actions {
  margin-top: 24px;
}

.clear-button {
  height: 36px;
  padding: 0 16px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  background: var(--accent);
  color: var(--cream);
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.clear-button:hover {
  border-color: var(--accent-press);
  background: var(--accent-press);
}
</style>


