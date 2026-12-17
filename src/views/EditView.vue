<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { IconNode } from 'lucide'
import IconEditor from '@/components/icon-editor/IconEditor.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useToast } from '@/composables/useToast'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import type {
  CustomCategoryId,
  CustomIconSource,
  IconPaint,
  LibraryIcon,
  LibraryId,
} from '@/types/icon'

const LAST_LIBRARY_KEY = 'forma.edit.lastLibrary'
const LAST_CATEGORY_KEY = 'forma.edit.lastCategory'

const router = useRouter()
const route = useRoute()
const library = useLibraryStore()
const settings = useSettingsStore()
const toast = useToast()

const editor = ref<InstanceType<typeof IconEditor> | null>(null)
const dirty = ref(false)
const saving = ref(false)
const saveError = ref('')

/** The confirm dialog also answers the router guard, so both paths share it. */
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

const { customCategories, customLibraries } = storeToRefs(library)
const { strokeWidth, color: settingsColor } = storeToRefs(settings)

/** The route addresses icons by name, so look beyond the active library. */
const icon = computed<LibraryIcon | undefined>(() => {
  const key = String(route.params.name)
  return (
    library.allIcons.find((entry) => entry.name === key) ??
    library.customIcons.find((entry) => entry.name === key) ??
    library.iconsOf('lucide').find((entry) => entry.name === key)
  )
})

const paint = computed<IconPaint>(() => icon.value?.custom?.paint ?? 'stroke')
const initialFillColor = computed(
  () => icon.value?.custom?.fillColor ?? settingsColor.value,
)
const initialStrokeColor = computed(
  () => icon.value?.custom?.strokeColor ?? settingsColor.value,
)
const initialFillOpacity = computed(
  () => icon.value?.custom?.fillOpacity ?? 1,
)
const initialStrokeOpacity = computed(
  () => icon.value?.custom?.strokeOpacity ?? 1,
)
const initialStrokeWidth = computed(
  () => icon.value?.custom?.strokeWidth ?? strokeWidth.value,
)
const initialFillEnabled = computed(() => icon.value?.custom?.fillEnabled)
const initialFillVisible = computed(() => icon.value?.custom?.fillVisible)
const initialStrokeEnabled = computed(() => icon.value?.custom?.strokeEnabled)
const initialStrokeVisible = computed(() => icon.value?.custom?.strokeVisible)
const initialAliases = computed(() => icon.value?.aliases ?? [])

const ready = ref(false)
const name = ref('')
const libraryId = ref<LibraryId>('lucide')
const categoryId = ref<CustomCategoryId | null>(null)

const categoriesOf = (id: LibraryId) =>
  customCategories.value.filter((category) => category.libraryId === id)

/** A copy name is unique inside the destination library. */
const copyNameFor = (base: string, id: LibraryId): string => {
  let candidate = `${base}-edited`
  let suffix = 2
  while (library.isNameTaken(candidate, id)) {
    candidate = `${base}-edited-${suffix}`
    suffix += 1
  }
  return candidate
}

const remember = (
  destination: LibraryId,
  category: CustomCategoryId | null,
) => {
  window.localStorage.setItem(LAST_LIBRARY_KEY, destination)
  if (category) window.localStorage.setItem(LAST_CATEGORY_KEY, category)
  else window.localStorage.removeItem(LAST_CATEGORY_KEY)
}

onMounted(() => {
  const target = icon.value
  if (!target) {
    void router.replace({ name: 'library' })
    return
  }

  // Custom icons stay where they are, including a builtin library they were
  // imported into. Builtin artwork is copied into the custom library used last
  // time, so repeated edits of shipped icons stay together.
  if (target.custom) {
    libraryId.value = target.custom.libraryId
    categoryId.value = categoriesOf(libraryId.value).some(
      (category) => category.id === target.custom?.categoryId,
    )
      ? (target.custom.categoryId as CustomCategoryId)
      : null
  } else {
    let chosen: LibraryId | undefined
    const savedLibrary = window.localStorage.getItem(LAST_LIBRARY_KEY)
    if (
      savedLibrary &&
      customLibraries.value.some((item) => item.id === savedLibrary)
    ) {
      chosen = savedLibrary as LibraryId
    } else if (customLibraries.value.length) {
      chosen = customLibraries.value[0]?.id
    } else {
      chosen = library.createLibrary('Custom')?.id
    }

    libraryId.value = chosen ?? 'lucide'
    const savedCategory = window.localStorage.getItem(LAST_CATEGORY_KEY)
    categoryId.value =
      savedCategory &&
      categoriesOf(libraryId.value).some(
        (category) => category.id === savedCategory,
      )
        ? (savedCategory as CustomCategoryId)
        : null
  }

  name.value = target.custom
    ? target.name
    : copyNameFor(target.name, libraryId.value)
  ready.value = true
})

const reasonMessage = (reason: 'duplicate' | 'empty' | 'readonly', name: string): string => {
  if (reason === 'duplicate') return `An icon named “${name}” already exists in this library.`
  if (reason === 'readonly') return 'The shipped Lucide library is read-only. Save into a custom library.'
  return 'Draw at least one shape before saving this icon.'
}

/** A fresh edit clears the previous failure banner. */
const onDirty = (value: boolean): void => {
  dirty.value = value
  if (value) saveError.value = ''
}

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
  const target = icon.value
  if (!target || saving.value) return
  saving.value = true
  saveError.value = ''

  if (!payload.nodes.length) {
    saveError.value = reasonMessage('empty', payload.name)
    toast.showToast(saveError.value, 'error')
    saving.value = false
    return
  }

  if (target.custom) {
    const source: CustomIconSource = {
      ...target.custom.source,
      elements: payload.nodes.length,
    }
    const result = library.updateCustomIcon(target.name, {
      name: payload.name,
      categoryId: payload.categoryId,
      libraryId: payload.libraryId,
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
      source,
    })
    if (!result.ok) {
      saveError.value = reasonMessage(result.reason, payload.name)
      toast.showToast(saveError.value, 'error')
      saving.value = false
      return
    }
  } else {
    // Builtin artwork is immutable: an edit always produces a custom copy.
    const source: CustomIconSource = {
      fileName: null,
      viewBox: '0 0 24 24',
      elements: payload.nodes.length,
      strokeWidth: payload.strokeWidth,
      bytes: 0,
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
      source,
    })
    if (!result.ok) {
      saveError.value = reasonMessage(result.reason, payload.name)
      toast.showToast(saveError.value, 'error')
      saving.value = false
      return
    }
  }

  remember(payload.libraryId, payload.categoryId)
  saving.value = false
  editor.value?.markClean()
  name.value = payload.name
  libraryId.value = payload.libraryId
  categoryId.value = payload.categoryId
  dirty.value = false
  toast.showToast(`Saved “${payload.name}”.`, 'success')

  // Stay in the editor; only a rename needs a new address. A first save of
  // builtin artwork creates a custom copy, which is a new name by definition.
  if (payload.name !== String(route.params.name)) {
    void router.replace({ name: 'edit', params: { name: payload.name } })
  }
}

const cancel = async () => {
  if (dirty.value) {
    const discard = await askDiscard()
    if (!discard) return
  }
  allowLeave = true
  void router.push({ name: 'library' })
}

onBeforeRouteLeave(async () => {
  if (!dirty.value || allowLeave) return true
  return askDiscard()
})

onBeforeUnmount(() => {
  // An auto-created "Custom" bucket only survives once it holds the icon.
  library.pruneEmptyLibraries()
})
</script>

<template>
  <IconEditor
    v-if="ready && icon"
    ref="editor"
    :key="icon.name"
    :initial-nodes="icon.nodes"
    :paint="paint"
    :initial-fill-color="initialFillColor"
    :initial-stroke-color="initialStrokeColor"
    :initial-fill-opacity="initialFillOpacity"
    :initial-stroke-opacity="initialStrokeOpacity"
    :initial-stroke-width="initialStrokeWidth"
    :initial-fill-enabled="initialFillEnabled"
    :initial-fill-visible="initialFillVisible"
    :initial-stroke-enabled="initialStrokeEnabled"
    :initial-stroke-visible="initialStrokeVisible"
    :initial-aliases="initialAliases"
    :initial-name="name"
    :initial-library-id="libraryId"
    :initial-category-id="categoryId"
    :ignore-name="icon.custom ? icon.name : null"
    save-label="Save"
    :save-error="saveError"
    @save="save"
    @cancel="cancel"
    @update:dirty="onDirty"
  />

  <ConfirmDialog
    :open="confirmOpen"
    title="Discard changes?"
    body="This icon has unsaved changes. Leaving now loses them."
    confirm-label="Discard"
    cancel-label="Keep editing"
    tone="danger"
    @confirm="settleConfirm(true)"
    @cancel="settleConfirm(false)"
  />
</template>
