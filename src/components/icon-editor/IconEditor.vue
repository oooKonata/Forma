<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import type { IconNode } from 'lucide'
import FormSelect from '@/components/FormSelect.vue'
import StudioCanvas from '@/components/studio/StudioCanvas.vue'
import StudioToolbar from '@/components/studio/StudioToolbar.vue'
import IconProperties from '@/components/studio/IconProperties.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useLibraryStore, slugify } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { useStudioStore } from '@/stores/studio'
import { elementsToNodes, nodesToElements } from '@/utils/icon-nodes'
import type {
  CustomCategoryId,
  IconPaint,
  LibraryId,
} from '@/types/icon'
import type { ImportWarning } from '@/types/import'

/**
 * One icon editor, shared by /import and /edit (and anything else that needs to
 * edit a 24 × 24 glyph). The geometry lives in the Studio document store, the
 * metadata lives here, and the page only decides what happens on save.
 */
const props = withDefaults(
  defineProps<{
    initialNodes: IconNode
    paint: IconPaint
    heading: string
    subheading?: string
    initialName: string
    initialLibraryId: LibraryId
    initialCategoryId?: CustomCategoryId | null
    /** Import may target the shipped Lucide set; edit stays in user libraries. */
    allowBuiltinLibrary?: boolean
    warnings?: ImportWarning[]
    /** Ignore this icon when checking duplicate names (rename in place). */
    ignoreName?: string | null
    saveLabel?: string
    cancelLabel?: string
  }>(),
  {
    subheading: '',
    initialCategoryId: null,
    allowBuiltinLibrary: false,
    warnings: () => [],
    ignoreName: null,
    saveLabel: 'Save icon',
    cancelLabel: 'Cancel',
  },
)

const emit = defineEmits<{
  save: [
    payload: {
      name: string
      libraryId: LibraryId
      categoryId: CustomCategoryId | null
      nodes: IconNode
      paint: IconPaint
    },
  ]
  cancel: []
}>()

const library = useLibraryStore()
const settings = useSettingsStore()
const editor = useStudioStore()
const { customCategories, libraries, customLibraries } = storeToRefs(library)

const name = ref(props.initialName)
const libraryId = ref<LibraryId>(props.initialLibraryId)
const categoryId = ref<CustomCategoryId | null>(props.initialCategoryId ?? null)
const creatingLibrary = ref(false)
const creatingCategory = ref(false)
const newLibraryLabel = ref('')
const newCategoryLabel = ref('')

const destinationOptions = computed(() => {
  // Edit normally only targets user libraries. The one exception is a custom
  // icon saved into a builtin library: keep that library selectable so the icon
  // can be edited in place instead of silently being moved.
  const scope = props.allowBuiltinLibrary
    ? libraries.value
    : [
        ...customLibraries.value,
        ...libraries.value.filter(
          (item) =>
            item.builtin &&
            item.id === props.initialLibraryId &&
            libraryId.value === props.initialLibraryId,
        ),
      ]
  return scope.map((item) => ({ value: item.id, label: item.label }))
})

const currentLibrary = computed(() =>
  libraries.value.find((item) => item.id === libraryId.value),
)

const categoriesOf = (id: LibraryId) =>
  customCategories.value.filter((category) => category.libraryId === id)

const categoryOptions = computed(() => [
  { value: '', label: 'All' },
  ...categoriesOf(libraryId.value).map((category) => ({
    value: category.id,
    label: category.label,
  })),
])

/** The canvas follows the live document. */
const nodes = computed(() => elementsToNodes(editor.elements))

const nameTaken = computed(() => {
  const trimmed = name.value.trim()
  if (!trimmed) return false
  const next = slugify(trimmed)
  return library.iconsOf(libraryId.value).some((icon) => {
    if (
      props.ignoreName &&
      icon.name === props.ignoreName &&
      icon.custom?.libraryId === props.initialLibraryId
    ) {
      return false
    }
    return slugify(icon.name) === next
  })
})

const nameError = computed(() => {
  if (!name.value.trim()) return null
  if (!nameTaken.value) return null
  return `“${name.value.trim()}” already exists in ${currentLibrary.value?.label ?? 'this library'}.`
})

const canSave = computed(
  () =>
    Boolean(name.value.trim()) &&
    !nameError.value &&
    nodes.value.length > 0,
)

const selectLibrary = (value: string) => {
  libraryId.value = value as LibraryId
  categoryId.value = null
}

const selectCategory = (value: string) => {
  categoryId.value = (value || null) as CustomCategoryId | null
}

const startCreatingLibrary = () => {
  creatingLibrary.value = true
  newLibraryLabel.value = ''
}

const startCreatingCategory = () => {
  creatingCategory.value = true
  newCategoryLabel.value = ''
}

const commitLibrary = () => {
  const created = library.createLibrary(newLibraryLabel.value)
  creatingLibrary.value = false
  newLibraryLabel.value = ''
  if (!created) return
  libraryId.value = created.id
  categoryId.value = null
}

const commitCategory = () => {
  const created = library.createCategory(newCategoryLabel.value, libraryId.value)
  creatingCategory.value = false
  newCategoryLabel.value = ''
  if (created) categoryId.value = created.id
}

const save = () => {
  if (!canSave.value) return
  emit('save', {
    name: name.value.trim(),
    libraryId: libraryId.value,
    categoryId: categoryId.value,
    nodes: nodes.value,
    paint: editor.paint,
  })
}

const cancel = () => emit('cancel')

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    cancel()
    return
  }
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    save()
  }
}

onMounted(() => {
  const scope = props.allowBuiltinLibrary
    ? libraries.value
    : [
        ...customLibraries.value,
        ...libraries.value.filter(
          (item) => item.builtin && item.id === props.initialLibraryId,
        ),
      ]
  let destination = scope.find((item) => item.id === props.initialLibraryId)?.id
  if (!destination) destination = scope[0]?.id

  // Editing always needs a user library to live in; create the same "Custom"
  // bucket the old review page used when none exists yet.
  if (!destination && !props.allowBuiltinLibrary) {
    destination = library.createLibrary('Custom')?.id
  }

  if (destination) libraryId.value = destination
  categoryId.value = categoriesOf(libraryId.value).some(
    (category) => category.id === props.initialCategoryId,
  )
    ? (props.initialCategoryId ?? null)
    : null

  editor.load(nodesToElements(props.initialNodes), props.paint)
  editor.color = settings.color
  editor.strokeWidth = settings.strokeWidth
  editor.setTool('select')

  nextTick(() => {
    window.addEventListener('keydown', onKeydown)
  })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <section class="icon-editor-page" aria-label="Icon editor">
    <header class="editor-header">
      <h1 class="head-title">{{ heading }}</h1>
      <p v-if="subheading" class="head-sub">{{ subheading }}</p>
    </header>

    <div class="editor-workspace">
      <aside class="editor-card editor-properties">
        <IconProperties compact />
      </aside>

      <main class="editor-card editor-canvas">
        <div class="canvas-frame">
          <StudioCanvas />
        </div>
        <StudioToolbar :show-props="false" />
      </main>

      <aside class="editor-card editor-save">
        <form class="save-form" @submit.prevent="save">
          <ul v-if="warnings.length" class="warnings">
            <li v-for="warning in warnings" :key="warning.code">
              {{ warning.message }}
            </li>
          </ul>

          <div class="field-stack">
            <label class="field">
              <span class="field-label">Name</span>
              <input
                v-model="name"
                type="text"
                class="field-input"
                :class="{ 'is-invalid': nameTaken }"
                spellcheck="false"
                autocomplete="off"
                placeholder="icon-name"
              />
              <p v-if="nameError" class="field-error">{{ nameError }}</p>
            </label>

            <div class="field">
              <div class="field-head">
                <span class="field-label">Library</span>
                <button
                  v-if="!creatingLibrary"
                  type="button"
                  class="field-add"
                  title="New library"
                  aria-label="New library"
                  @click="startCreatingLibrary"
                >
                  <UiIcon name="Plus" :size="16" />
                </button>
              </div>

              <FormSelect
                v-if="!creatingLibrary"
                :model-value="libraryId"
                :options="destinationOptions"
                label="Library"
                @update:model-value="selectLibrary"
              />

              <div v-else class="category-row">
                <input
                  v-model="newLibraryLabel"
                  type="text"
                  class="field-input"
                  placeholder="New library name"
                  autofocus
                  @keydown.enter.prevent="commitLibrary"
                />
                <button type="button" class="icon-button" @click="commitLibrary">
                  <UiIcon name="Check" :size="16" />
                </button>
              </div>
            </div>

            <div class="field">
              <div class="field-head">
                <span class="field-label">Category</span>
                <button
                  v-if="!creatingCategory"
                  type="button"
                  class="field-add"
                  title="New category"
                  aria-label="New category"
                  @click="startCreatingCategory"
                >
                  <UiIcon name="Plus" :size="16" />
                </button>
              </div>

              <FormSelect
                v-if="!creatingCategory"
                :model-value="categoryId ?? ''"
                :options="categoryOptions"
                label="Category"
                @update:model-value="selectCategory"
              />

              <div v-else class="category-row">
                <input
                  v-model="newCategoryLabel"
                  type="text"
                  class="field-input"
                  placeholder="New category name"
                  autofocus
                  @keydown.enter.prevent="commitCategory"
                />
                <button type="button" class="icon-button" @click="commitCategory">
                  <UiIcon name="Check" :size="16" />
                </button>
              </div>
            </div>
          </div>

          <div class="form-actions">
            <button type="button" class="ghost" @click="cancel">
              {{ cancelLabel }}
            </button>
            <button type="submit" class="primary" :disabled="!canSave">
              {{ saveLabel }}
            </button>
          </div>
        </form>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.icon-editor-page {
  width: 100%;
  padding: 24px 0;
}

.editor-header {
  margin-bottom: 24px;
  padding: 24px 28px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.head-title {
  margin: 0;
  font-size: 24px;
  font-weight: 550;
  line-height: 1.2;
  letter-spacing: -0.01em;
}

.head-sub {
  max-width: 760px;
  margin: 8px 0 0;
  color: var(--muted);
  font-size: var(--text-body);
  line-height: 1.55;
}

/* Cards across, not columns of a split workspace: 300 / 1fr / 340. */
.editor-workspace {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr) 340px;
  align-items: start;
  gap: 24px;
}

.editor-card {
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.editor-properties {
  padding: 20px;
}

.editor-canvas {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 20px;
}

.canvas-frame {
  width: min(600px, 100%);
}

.editor-canvas :deep(.studio-toolbar) {
  width: min(600px, 100%);
}

.editor-save {
  padding: 24px;
}

.save-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.field-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.warnings {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  margin: 0;
  padding: 12px 14px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent) 7%, transparent);
  color: var(--ink);
  font-size: 12px;
  line-height: 1.5;
  list-style: none;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 20px;
}

.field-label {
  display: block;
  min-height: 20px;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 20px;
  letter-spacing: 0;
}

.field-add {
  display: grid;
  width: 20px;
  height: 20px;
  padding: 0;
  place-items: center;
  line-height: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.field-add:hover {
  background: var(--hover-fill);
  color: var(--ink);
}

.field-error {
  margin: 0;
  color: var(--accent);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  line-height: 1.4;
}

.field-input {
  width: 100%;
  height: 36px;
  padding: 0 7px 0 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: inherit;
  font-size: var(--text-body);
  transition:
    border-color 160ms ease,
    background-color 160ms ease,
    box-shadow 160ms ease;
}

.field-input:hover,
.field-input:focus {
  border-color: var(--line-strong);
  background: var(--paper-raised);
  outline: none;
  box-shadow: 0 0 0 3px rgba(27, 26, 22, 0.04);
}

.field-input.is-invalid,
.field-input.is-invalid:focus {
  border-color: var(--accent);
}

.category-row {
  display: flex;
  gap: 8px;
}

.icon-button {
  display: grid;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
  cursor: pointer;
}

.icon-button:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.ghost,
.primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--paper-card);
  color: var(--ink);
  font-family: inherit;
  font-size: var(--text-body);
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease;
}

.ghost:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
}

.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.primary:hover:not(:disabled) {
  border-color: var(--accent-press);
  background: var(--accent-press);
}

.primary:disabled {
  cursor: default;
  opacity: 0.4;
}

.form-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 4px;
}

.form-actions .ghost,
.form-actions .primary {
  width: 100%;
}
</style>
