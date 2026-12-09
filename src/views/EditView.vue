<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'
import type { IconNode } from 'lucide'
import IconEditor from '@/components/icon-editor/IconEditor.vue'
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

const { customCategories, customLibraries } = storeToRefs(library)
const { strokeWidth } = storeToRefs(settings)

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

const save = (payload: {
  name: string
  libraryId: LibraryId
  categoryId: CustomCategoryId | null
  nodes: IconNode
  paint: IconPaint
}) => {
  const target = icon.value
  if (!target) return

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
      paint: payload.paint,
      source,
    })
    if (!result.ok) return
  } else {
    // Builtin artwork is immutable: an edit always produces a custom copy.
    const source: CustomIconSource = {
      fileName: null,
      viewBox: '0 0 24 24',
      elements: payload.nodes.length,
      strokeWidth: strokeWidth.value,
      bytes: 0,
    }
    const result = library.addCustomIcon({
      name: payload.name,
      nodes: payload.nodes,
      paint: payload.paint,
      categoryId: payload.categoryId,
      libraryId: payload.libraryId,
      source,
    })
    if (!result.ok) return
  }

  remember(payload.libraryId, payload.categoryId)
  void router.push({ name: 'library' })
}

const cancel = () => {
  void router.push({ name: 'library' })
}

onBeforeUnmount(() => {
  // An auto-created "Custom" bucket only survives once it holds the icon.
  library.pruneEmptyLibraries()
})
</script>

<template>
  <IconEditor
    v-if="ready && icon"
    :key="icon.name"
    :initial-nodes="icon.nodes"
    :paint="paint"
    heading="Edit icon"
    subheading="Adjust the geometry on the canvas, then name it and choose where the result lives. Builtin artwork is never changed — saving it creates a copy in a custom library."
    :initial-name="name"
    :initial-library-id="libraryId"
    :initial-category-id="categoryId"
    :ignore-name="icon.custom ? icon.name : null"
    save-label="Save icon"
    @save="save"
    @cancel="cancel"
  />
</template>
