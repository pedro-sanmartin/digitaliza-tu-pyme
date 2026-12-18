<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { Plus, Settings2 } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { AppButton, InputField, SelectField, type SelectOption } from '@/shared/ui'
import { catalogApi } from '../api/catalog.api'
import { CATEGORIES_KEY, useCategories } from '../queries'
import CategoriesDialog from './CategoriesDialog.vue'

/** Categoría del producto (decisión 7 de 2A-2): elegir, crear en el momento o administrar. */
defineProps<{ error?: string }>()
const model = defineModel<string>({ required: true })

const NEW = '__nueva__'
const queryClient = useQueryClient()
const { data: categories } = useCategories()

const selected = ref(model.value)
watch(model, (value) => (selected.value = value))
watch(selected, (value) => {
  if (value === NEW) {
    creating.value = true
    void nextTick(() => newField.value?.$el.querySelector('input')?.focus())
  } else {
    model.value = value
  }
})

const options = computed<SelectOption[]>(() => [
  { value: '', label: 'Sin categoría' },
  ...(categories.value ?? []).map((item) => ({ value: String(item.id), label: item.name })),
  { value: NEW, label: '+ Nueva categoría' },
])

// Si la categoría elegida se borra en "Administrar", el producto queda sin categoría.
watch(categories, (items) => {
  if (items && model.value && !items.some((item) => String(item.id) === model.value)) model.value = ''
})

const creating = ref(false)
const newName = ref('')
const newError = ref<string | undefined>()
const saving = ref(false)
const managing = ref(false)
const newField = useTemplateRef<InstanceType<typeof InputField>>('newField')

function cancelNew(): void {
  creating.value = false
  newName.value = ''
  newError.value = undefined
  selected.value = model.value
}

async function createCategory(): Promise<void> {
  const name = newName.value.trim()
  if (name.length < 2) {
    newError.value = 'El nombre debe tener al menos 2 caracteres.'
    return
  }
  saving.value = true
  newError.value = undefined
  try {
    const category = await catalogApi.createCategory(name)
    await queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY })
    creating.value = false
    newName.value = ''
    model.value = String(category.id)
    selected.value = model.value
  } catch (cause) {
    newError.value = cause instanceof ApiError ? (cause.fieldError('name') ?? cause.detail) : 'No pudimos crear la categoría.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-gutter-sm">
    <SelectField v-model="selected" label="Categoría" name="categoryId" :options="options" :error="error" />
    <div v-if="creating" class="flex flex-col gap-gutter-sm rounded-md border border-outline-variant bg-surface-container p-gutter-md">
      <InputField
        ref="newField"
        v-model="newName"
        label="Nombre de la nueva categoría"
        name="newCategory"
        maxlength="100"
        placeholder="Ej: Panes"
        :error="newError"
        @keydown.enter.prevent="createCategory"
      />
      <div class="flex flex-wrap gap-gutter-sm">
        <AppButton variant="secondary" :icon="Plus" :loading="saving" @click="createCategory">Crear categoría</AppButton>
        <AppButton variant="ghost" @click="cancelNew">Cancelar</AppButton>
      </div>
    </div>
    <button
      type="button"
      class="inline-flex min-h-11 cursor-pointer items-center gap-gutter-xs self-start rounded-sm font-label text-label-md text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      @click="managing = true"
    >
      <Settings2 class="size-4" aria-hidden="true" />
      Administrar categorías
    </button>
    <CategoriesDialog v-model:open="managing" />
  </div>
</template>
