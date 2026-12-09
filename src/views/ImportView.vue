<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import IconEditor from '@/components/icon-editor/IconEditor.vue'
import { useImportStore } from '@/stores/import'
import { useLibraryStore } from '@/stores/library'
import type { IconNode } from 'lucide'
import type { CustomCategoryId, IconPaint, LibraryId } from '@/types/icon'

const router = useRouter()
const importer = useImportStore()
const library = useLibraryStore()

const { draft } = storeToRefs(importer)
const { activeLibraryId } = storeToRefs(library)

const cancel = () => {
  importer.clear()
  router.push({ name: 'library' })
}

const save = (payload: {
  name: string
  libraryId: LibraryId
  categoryId: CustomCategoryId | null
  nodes: IconNode
  paint: IconPaint
}) => {
  const current = draft.value
  if (!current) return

  const result = library.addCustomIcon({
    name: payload.name,
    nodes: payload.nodes,
    paint: payload.paint,
    categoryId: payload.categoryId,
    libraryId: payload.libraryId,
    source: { ...current.source, elements: payload.nodes.length },
  })

  if (!result.ok) return

  importer.clear()
  router.push({ name: 'library' })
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
    heading="Review icon"
    subheading="The shape is measured, centred on a 24 grid and painted with your current colour. Adjust it on the canvas, name it, pick a library, then save."
    :initial-name="draft.suggestedName"
    :initial-library-id="activeLibraryId"
    :warnings="draft.warnings"
    allow-builtin-library
    save-label="Save icon"
    @save="save"
    @cancel="cancel"
  />
</template>
