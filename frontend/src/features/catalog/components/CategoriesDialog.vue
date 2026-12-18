<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { Check, Pencil, Trash2, X } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { AppButton, AppDialog, InputField } from '@/shared/ui'
import { catalogApi, type Category } from '../api/catalog.api'
import { invalidateCatalog, useCategories } from '../queries'

/** "Administrar categorías" (decisión 7 de 2A-2): renombrar y borrar; sus productos quedan sin categoría. */
const open = defineModel<boolean>('open', { default: false })

const queryClient = useQueryClient()
const { data: categories, isPending, isError, refetch } = useCategories()

const editingId = ref<number | null>(null)
const editName = ref('')
const confirmingId = ref<number | null>(null)
const working = ref(false)
const error = ref<string | null>(null)
const status = ref('')

watch(open, (value) => {
  if (value) reset()
})

function reset(): void {
  editingId.value = null
  confirmingId.value = null
  error.value = null
}

function startEdit(category: Category): void {
  reset()
  editingId.value = category.id
  editName.value = category.name
}

async function run(action: () => Promise<unknown>, message: string): Promise<void> {
  if (working.value) return
  working.value = true
  error.value = null
  try {
    await action()
    await invalidateCatalog(queryClient)
    reset()
    status.value = message
  } catch (cause) {
    error.value = cause instanceof ApiError ? (cause.fieldError('name') ?? cause.detail) : 'Tuvimos un problema. Intenta nuevamente.'
  } finally {
    working.value = false
  }
}

function saveName(category: Category): void {
  const name = editName.value.trim()
  if (name.length < 2) {
    error.value = 'El nombre debe tener al menos 2 caracteres.'
    return
  }
  if (name === category.name) {
    reset()
    return
  }
  void run(() => catalogApi.renameCategory(category.id, name), `Categoría renombrada a "${name}".`)
}

function remove(category: Category): void {
  void run(() => catalogApi.removeCategory(category.id), `Borraste la categoría "${category.name}".`)
}

const countLabel = (count: number) => (count === 1 ? '1 producto' : `${count} productos`)
</script>

<template>
  <AppDialog v-model:open="open" title="Administrar categorías" description="Renombra o borra tus categorías.">
    <p class="sr-only" aria-live="polite">{{ status }}</p>
    <p v-if="error" role="alert" class="font-body text-body-sm text-error">{{ error }}</p>
    <p v-if="isPending" class="font-body text-body-md text-on-surface-variant">Cargando categorías…</p>
    <div v-else-if="isError" class="flex flex-col items-start gap-gutter-sm">
      <p class="font-body text-body-md text-on-surface">No pudimos cargar tus categorías.</p>
      <AppButton variant="secondary" @click="refetch()">Reintentar</AppButton>
    </div>
    <p v-else-if="!categories?.length" class="font-body text-body-md text-on-surface-variant">
      Todavía no tienes categorías. Créalas desde el formulario de un producto.
    </p>
    <ul v-else class="flex max-h-[50vh] flex-col divide-y divide-outline-variant overflow-y-auto">
      <li v-for="category in categories" :key="category.id" class="flex flex-col gap-gutter-sm py-gutter-sm">
        <!-- Sin <form>: el diálogo vive dentro del formulario del producto (no se anidan formularios). -->
        <div v-if="editingId === category.id" class="flex items-end gap-gutter-sm">
          <InputField
            v-model="editName"
            :label="`Nuevo nombre para ${category.name}`"
            name="categoryName"
            maxlength="100"
            @keydown.enter.prevent="saveName(category)"
          />
          <button
            type="button"
            aria-label="Guardar nombre"
            :disabled="working"
            class="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
            @click="saveName(category)"
          >
            <Check class="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Cancelar"
            class="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
            @click="reset"
          >
            <X class="size-5" aria-hidden="true" />
          </button>
        </div>
        <div v-else-if="confirmingId === category.id" class="flex flex-col gap-gutter-sm">
          <p class="font-body text-body-md text-on-surface">
            ¿Borrar "{{ category.name }}"? Sus {{ countLabel(category.productCount) }} quedarán sin categoría.
          </p>
          <div class="flex flex-wrap gap-gutter-sm">
            <AppButton variant="danger" :loading="working" @click="remove(category)">Borrar categoría</AppButton>
            <AppButton variant="ghost" @click="reset">Cancelar</AppButton>
          </div>
        </div>
        <div v-else class="flex items-center justify-between gap-gutter-sm">
          <div class="flex min-w-0 flex-col">
            <span class="truncate font-label text-label-lg text-on-surface">{{ category.name }}</span>
            <span class="font-body text-body-sm text-on-surface-variant">{{ countLabel(category.productCount) }}</span>
          </div>
          <div class="flex shrink-0 gap-1">
            <button
              type="button"
              :aria-label="`Renombrar ${category.name}`"
              class="inline-flex size-11 cursor-pointer items-center justify-center rounded-md text-on-surface-variant hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
              @click="startEdit(category)"
            >
              <Pencil class="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              :aria-label="`Borrar ${category.name}`"
              class="inline-flex size-11 cursor-pointer items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-error focus-visible:outline-2 focus-visible:outline-primary"
              @click="reset(); confirmingId = category.id"
            >
              <Trash2 class="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </li>
    </ul>
    <template #actions>
      <AppButton variant="secondary" @click="open = false">Listo</AppButton>
    </template>
  </AppDialog>
</template>
