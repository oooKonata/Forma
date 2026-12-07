<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import FormSelect from '@/components/FormSelect.vue'
import IconGlyph from '@/components/IconGlyph.vue'
import IconLattice from '@/components/IconLattice.vue'
import SvgCodeBlock from '@/components/SvgCodeBlock.vue'
import UiIcon from '@/components/UiIcon.vue'
import { useImportStore } from '@/stores/import'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { makeSvg } from '@/utils/svg'
import type { CustomCategoryId, IconPaint, LibraryId } from '@/types/icon'

const router = useRouter()
const importer = useImportStore()
const library = useLibraryStore()
const settings = useSettingsStore()

const { draft } = storeToRefs(importer)
const { customCategories, libraries, activeLibraryId } = storeToRefs(library)
const { color, size, strokeWidth } = storeToRefs(settings)


const name = ref('')
const paint = computed<IconPaint>(() => draft.value?.paint ?? 'stroke')
const defaultLibraryId = (): LibraryId => activeLibraryId.value
const libraryId = ref<LibraryId>(defaultLibraryId())
const categoryId = ref<CustomCategoryId | null>(null)
const creatingCategory = ref(false)
const newCategoryLabel = ref('')
const creatingLibrary = ref(false)
const newLibraryLabel = ref('')
const message = ref<string | null>(null)

const categoriesOf = (id: LibraryId) =>
  customCategories.value.filter((category) => category.libraryId === id)

watch(
  draft,
  (next) => {
    if (!next) return
    name.value = next.suggestedName
    libraryId.value = defaultLibraryId()
    categoryId.value = null
    message.value = null
  },
  { immediate: true },
)

watch(libraryId, () => {
  categoryId.value = null
})

const code = computed(() =>
  draft.value
    ? makeSvg(
        draft.value.nodes,
        { color: color.value, size: size.value, strokeWidth: strokeWidth.value },
        paint.value,
      )
    : '',
)

const libraryLabel = computed(
  () => libraries.value.find((item) => item.id === libraryId.value)?.label ?? '',
)

const categoryOptions = computed(() =>
  categoriesOf(libraryId.value).map((category) => ({
    id: category.id,
    label: category.label,
  })),
)

const librarySelectOptions = computed(() =>
  libraries.value.map((item) => ({ value: item.id, label: item.label })),
)

const categorySelectOptions = computed(() => [
  { value: '', label: 'All' },
  ...categoryOptions.value.map((option) => ({ value: option.id, label: option.label })),
])

const selectCategory = (value: string) => {
  categoryId.value = (value || null) as CustomCategoryId | null
}

/** Names are unique inside one library, so the check follows the select. */
const nameTaken = computed(() => {
  const trimmed = name.value.trim()
  return trimmed ? library.isNameTaken(trimmed, libraryId.value) : false
})

const nameError = computed(() => {
  if (!name.value.trim()) return null
  if (nameTaken.value) {
    return `“${name.value.trim()}” already exists in ${libraryLabel.value}.`
  }
  return null
})

const canSave = computed(
  () => Boolean(draft.value) && Boolean(name.value.trim()) && !nameError.value,
)

const startCreatingCategory = () => {
  creatingCategory.value = true
  newCategoryLabel.value = ''
}

const startCreatingLibrary = () => {
  creatingLibrary.value = true
  newLibraryLabel.value = ''
}

const commitLibrary = () => {
  const created = library.createLibrary(newLibraryLabel.value)
  creatingLibrary.value = false
  newLibraryLabel.value = ''
  if (created) libraryId.value = created.id
}

const commitCategory = () => {
  const created = library.createCategory(newCategoryLabel.value, libraryId.value)
  if (!created) {
    creatingCategory.value = false
    return
  }
  categoryId.value = created.id
  creatingCategory.value = false
  newCategoryLabel.value = ''
}

const cancel = () => {
  importer.clear()
  router.push({ name: 'library' })
}

const save = () => {
  const current = draft.value
  if (!current || !canSave.value) {
    if (nameError.value) message.value = nameError.value
    return
  }

  const result = library.addCustomIcon({
    name: name.value,
    nodes: current.nodes,
    paint: paint.value,
    categoryId: categoryId.value,
    libraryId: libraryId.value,
    source: current.source,
  })

  if (!result.ok) {
    message.value =
      result.reason === 'duplicate'
        ? `“${name.value.trim()}” already exists in ${libraryLabel.value}.`
        : 'Give the icon a name.'
    return
  }

  importer.clear()
  router.push({ name: 'library' })
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    cancel()
    return
  }
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) save()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  // The review page only makes sense with a parsed draft behind it.
  if (!draft.value) void router.replace({ name: 'library' })
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <section class="import-page" aria-label="Import an icon">
    <header class="import-head">
      <div class="head-left">
        <div class="head-copy">
          <h1 class="head-title">Review icon</h1>
          <p class="head-sub">
            The shape is measured, centred on a 24 grid and painted with your
            current colour. Name it, pick a library, then save.
          </p>
        </div>
      </div>
    </header>

    <div v-if="draft" class="import-grid">
      <form class="panel panel-form" @submit.prevent="save">
        <div class="preview-frame">
          <IconLattice />
          <IconGlyph
            :nodes="draft.nodes"
            :color="color"
            :stroke-width="strokeWidth"
            :paint="paint"
          />
        </div>

        <ul v-if="draft.warnings.length" class="warnings">
          <li v-for="warning in draft.warnings" :key="warning.code">
            {{ warning.message }}
          </li>
        </ul>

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
            v-model="libraryId"
            :options="librarySelectOptions"
            label="Library"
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
            :options="categorySelectOptions"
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

        <div class="form-actions">
          <button type="button" class="ghost" @click="cancel">Cancel</button>
          <button type="submit" class="primary" :disabled="!canSave">Save</button>
        </div>
      </form>

      <div class="panel panel-code">
        <SvgCodeBlock :code="code" />
      </div>
    </div>


  </section>
</template>

<style scoped>
.import-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 24px 0;
}

.import-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.head-left {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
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
  transition: background-color 140ms ease, border-color 140ms ease;
}

.ghost:hover {
  border-color: var(--line-strong);
  background: var(--paper-raised);
  color: var(--ink);
}

.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--cream);
}

.primary:hover:not(:disabled) {
  border-color: #ef4a25;
  background: #ef4a25;
}

.primary:disabled {
  cursor: default;
  opacity: 0.4;
}

.head-title {
  margin: 0;
  font-size: 24px;
  font-weight: 550;
  letter-spacing: -0.01em;
}

.head-sub {
  max-width: 620px;
  margin: 6px 0 0;
  color: var(--muted);
  font-size: var(--text-body);
  line-height: 1.5;
}


.import-grid {
  display: grid;
  grid-template-columns: 386px minmax(0, 1fr);
  gap: 24px;
  align-items: stretch;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper-card);
}

.panel-code {
  --code-font-size: 14px;
  padding: 0;
  border: 0;
  background: transparent;
}

/* Same 24-cell frame as the preview panel, so a glyph is judged at a glance. */
.preview-frame {
  position: relative;
  display: grid;
  flex: 0 0 auto;
  box-sizing: border-box;
  width: 100%;
  margin: 0;
  padding: 8px;
  aspect-ratio: 1;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--paper-card);
  color: var(--ink);
}

/* The glyph fills the frame so the 24-cell lattice maps 1:1 onto its viewBox. */
.preview-frame > :deep(svg:not(.lattice)) {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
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

.field-label {
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: var(--text-small);
  letter-spacing: 0;
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 20px;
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


.form-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: auto;
}

.form-actions .ghost,
.form-actions .primary {
  width: 100%;
}

@media (max-width: 900px) {
  .import-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* Short viewports keep the card compact: actions sit right under the fields. */
@media (max-height: 860px) {
  .import-grid {
    align-items: start;
  }

  .form-actions {
    margin-top: 4px;
  }
}
</style>






















