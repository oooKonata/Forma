import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { importSvg } from '@/utils/svg-import'
import type { ImportDraft } from '@/types/import'

/** Holds the parsed-but-unsaved icon while the review page is open. */
export const useImportStore = defineStore('import', () => {
  const draft = ref<ImportDraft | null>(null)
  const error = ref<string | null>(null)
  const fileName = ref<string | null>(null)

  const hasDraft = computed(() => draft.value !== null)

  const loadFromText = (text: string, name: string | null = null): boolean => {
    fileName.value = name
    const result = importSvg(text, { fileName: name })

    if (!result.ok) {
      draft.value = null
      error.value = result.error
      return false
    }

    draft.value = result.draft
    error.value = null
    return true
  }

  const clear = () => {
    draft.value = null
    error.value = null
    fileName.value = null
  }

  return { draft, error, fileName, hasDraft, loadFromText, clear }
})
