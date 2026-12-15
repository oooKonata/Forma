<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { IconNode } from 'lucide'
import type { IconPaint } from '@/types/icon'
import { useToast } from '@/composables/useToast'
import { writeClipboard } from '@/utils/clipboard'
import { downloadSvg } from '@/utils/download'
import {
  buildReactComponent,
  buildVueComponent,
  componentName,
} from '@/utils/icon-export'

type Format = 'svg' | 'vue' | 'react'

const props = defineProps<{
  open: boolean
  name: string
  svg: string
  nodes: IconNode
  paint: IconPaint
  strokeWidth: number
}>()

const emit = defineEmits<{ close: [] }>()

const toast = useToast()
const format = ref<Format>('svg')
const copied = ref(false)
const closeButton = ref<HTMLButtonElement | null>(null)
let copyTimer: number | undefined

const formats: { id: Format; label: string }[] = [
  { id: 'svg', label: 'SVG' },
  { id: 'vue', label: 'Vue' },
  { id: 'react', label: 'React' },
]

const baseName = computed(
  () => componentName(props.name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(),
)

const code = computed(() => {
  if (format.value === 'svg') return props.svg
  const input = {
    name: props.name,
    nodes: props.nodes,
    paint: props.paint,
    strokeWidth: props.strokeWidth,
  }
  return format.value === 'vue'
    ? buildVueComponent(input)
    : buildReactComponent(input)
})

const filename = computed(() => {
  if (format.value === 'svg') return `${baseName.value}.svg`
  if (format.value === 'vue') return `${componentName(props.name)}.vue`
  return `${componentName(props.name)}.tsx`
})

const copy = async () => {
  try {
    await writeClipboard(code.value)
    copied.value = true
    toast.showToast('Copied to clipboard.', 'success')
    window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => {
      copied.value = false
    }, 1400)
  } catch {
    copied.value = false
    toast.showToast('Clipboard unavailable.', 'error')
  }
}

const download = () => {
  const extension = filename.value.split('.').pop() ?? 'txt'
  if (format.value === 'svg') {
    downloadSvg(filename.value, code.value)
    return
  }
  const mime =
    extension === 'vue' ? 'text/plain;charset=utf-8' : 'text/plain;charset=utf-8'
  const blob = new Blob([code.value], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename.value
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const close = () => {
  emit('close')
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      format.value = 'svg'
      window.addEventListener('keydown', onKeydown, true)
      void nextTick(() => closeButton.value?.focus())
      return
    }
    window.removeEventListener('keydown', onKeydown, true)
  },
  { immediate: true },
)

watch(code, () => {
  copied.value = false
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true)
  window.clearTimeout(copyTimer)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="export-backdrop" @pointerdown.self="close">
      <div
        class="export-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
      >
        <div class="export-head">
          <h2 id="export-title" class="export-title">Export icon</h2>
          <button
            ref="closeButton"
            type="button"
            class="export-close"
            title="Close"
            aria-label="Close export"
            @click="close"
          >
            ×
          </button>
        </div>

        <div class="export-tabs" role="tablist" aria-label="Export format">
          <button
            v-for="item in formats"
            :key="item.id"
            type="button"
            role="tab"
            class="export-tab"
            :class="{ 'is-active': format === item.id }"
            :aria-selected="format === item.id"
            @click="format = item.id"
          >
            {{ item.label }}
          </button>
        </div>

        <div class="export-code-wrap">
          <textarea
            class="export-code"
            :value="code"
            readonly
            spellcheck="false"
            aria-label="Export code"
          />
        </div>

        <div class="export-actions">
          <button type="button" class="export-button" @click="download">
            Download {{ filename }}
          </button>
          <button type="button" class="export-button is-accent" @click="copy">
            {{ copied ? 'Copied' : 'Copy code' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.export-backdrop {
  position: fixed;
  z-index: 210;
  display: grid;
  inset: 0;
  padding: 24px;
  place-items: center;
  background: rgba(27, 26, 22, 0.28);
}

.export-panel {
  display: flex;
  flex-direction: column;
  width: min(640px, 100%);
  max-height: min(80vh, 680px);
  gap: 14px;
  padding: 20px;
  border: 0;
  border-radius: 12px;
  background: var(--paper-card);
  box-shadow: 0 18px 48px rgba(27, 26, 22, 0.18);
}

.export-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.export-title {
  margin: 0;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-heading);
  font-weight: 550;
  line-height: 24px;
}

.export-close {
  display: grid;
  width: 30px;
  height: 30px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  font-size: 18px;
  line-height: 1;
}

.export-close:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.export-tabs {
  display: flex;
  gap: 6px;
}

.export-tab {
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--muted);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: var(--text-small);
  font-weight: 500;
}

.export-tab.is-active {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.export-code-wrap {
  min-height: 0;
  flex: 1;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--paper-raised);
}

.export-code {
  display: block;
  width: 100%;
  min-height: 220px;
  padding: 12px;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.55;
  resize: vertical;
  white-space: pre;
}

.export-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.export-button {
  height: 36px;
  padding: 0 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
  font-family: var(--font-ui);
  font-size: var(--text-body);
  font-weight: 500;
}

.export-button:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.export-button.is-accent {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.export-button.is-accent:hover {
  border-color: var(--accent-press);
  background: var(--accent-press);
}
</style>
