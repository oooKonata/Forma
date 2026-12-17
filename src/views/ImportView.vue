<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import IconEditor from '@/components/icon-editor/IconEditor.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useToast } from '@/composables/useToast'
import { useImportStore } from '@/stores/import'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import type { IconNode } from 'lucide'
import type { CustomCategoryId, IconPaint, LibraryId } from '@/types/icon'

const router = useRouter()
const importer = useImportStore()
const library = useLibraryStore()
const settings = useSettingsStore()

const { draft } = storeToRefs(importer)
const { activeLibraryId } = storeToRefs(library)
const toast = useToast()

const dirty = ref(false)
const saving = ref(false)
const saveError = ref('')
const confirmOpen = ref(false)
let pendingLeave: ((ok: boolean) => void) | null = null
let allowLeave = false

const askDiscard = (): Promise<boolean> => {
  confirmOpen.value = true
  return new Promise<boolean>((resolve) => {
    pendingLeave = resolve
  })
}

const settleConfirm = (ok: boolean): void => {
  confirmOpen.value = false
  const resolve = pendingLeave
  pendingLeave = null
  resolve?.(ok)
}

/** A fresh edit clears the previous failure banner. */
const onDirty = (value: boolean): void => {
  dirty.value = value
  if (value) saveError.value = ''
}

const reasonMessage = (
  reason: 'duplicate' | 'empty' | 'readonly',
  name: string,
): string => {
  if (reason === 'duplicate') {
    return `An icon named “${name}” already exists in this library.`
  }
  if (reason === 'readonly') {
    return 'The shipped Lucide library is read-only. Save into a custom library.'
  }
  return 'Draw at least one shape before saving this icon.'
}

const cancel = async () => {
  if (dirty.value) {
    const discard = await askDiscard()
    if (!discard) return
  }
  allowLeave = true
  importer.clear()
  void router.push({ name: 'library' })
}

onBeforeRouteLeave(async () => {
  if (!dirty.value || allowLeave) return true
  return askDiscard()
})

const save = (payload: {
  name: string
  libraryId: LibraryId
  categoryId: CustomCategoryId | null
  nodes: IconNode
  aliases: string[]
  paint: IconPaint
  fillEnabled: boolean
  fillVisible: boolean
  strokeEnabled: boolean
  strokeVisible: boolean
  fillColor: string
  strokeColor: string
  fillOpacity: number
  strokeOpacity: number
  strokeWidth: number
}) => {
  const current = draft.value
  if (!current || saving.value) return
  saving.value = true
  saveError.value = ''

  if (!payload.nodes.length) {
    saveError.value = reasonMessage('empty', payload.name)
    toast.showToast(saveError.value, 'error')
    saving.value = false
    return
  }

  const result = library.addCustomIcon({
    name: payload.name,
    nodes: payload.nodes,
    aliases: payload.aliases,
    paint: payload.paint,
    fillEnabled: payload.fillEnabled,
    fillVisible: payload.fillVisible,
    strokeEnabled: payload.strokeEnabled,
    strokeVisible: payload.strokeVisible,
    fillColor: payload.fillColor,
    strokeColor: payload.strokeColor,
    fillOpacity: payload.fillOpacity,
    strokeOpacity: payload.strokeOpacity,
    strokeWidth: payload.strokeWidth,
    categoryId: payload.categoryId,
    libraryId: payload.libraryId,
    source: { ...current.source, elements: payload.nodes.length },
  })

  if (!result.ok) {
    saveError.value = reasonMessage(result.reason, payload.name)
    toast.showToast(saveError.value, 'error')
    saving.value = false
    return
  }

  toast.showToast(`Saved “${result.name}”.`, 'success')
  importer.clear()
  allowLeave = true
  // Stay in the editor, now pointed at the saved icon instead of the draft.
  void router.replace({ name: 'edit', params: { name: result.name } })
}

onMounted(() => {
  // The review page only makes sense with a parsed draft behind it.
  if (!draft.value) void router.replace({ name: 'library' })
})
</script>

<template>
  <IconEditor
    v-if="draft"
    :key="draft.suggestedName"
    :initial-nodes="draft.nodes"
    :paint="draft.paint"
    :initial-fill-color="settings.color"
    :initial-stroke-color="settings.color"
    :initial-stroke-width="draft.source.strokeWidth ?? settings.strokeWidth"
    :initial-name="draft.suggestedName"
    :initial-library-id="activeLibraryId"
    :save-error="saveError"
    allow-builtin-library
    save-label="Save"
    @save="save"
    @cancel="cancel"
    @update:dirty="onDirty"
  />

  <ConfirmDialog
    :open="confirmOpen"
    title="Discard changes?"
    body="This imported icon has unsaved changes. Leaving now loses them."
    confirm-label="Discard"
    cancel-label="Keep editing"
    tone="danger"
    @confirm="settleConfirm(true)"
    @cancel="settleConfirm(false)"
  />
</template>
