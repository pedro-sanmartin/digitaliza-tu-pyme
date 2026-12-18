<script setup lang="ts">
import { computed } from 'vue'
import { SelectField, type SelectOption } from '@/shared/ui'
import { PRODUCT_FILTERS, type Category, type ProductFilter } from '../api/catalog.api'
import { FILTER_LABELS } from '../lib/list-params'

/**
 * Filtros del mockup P4: chips en móvil y tablet; lista lateral desde 1280 px. Un solo juego de
 * controles (sin duplicarlos por tamaño). En móvil se pliegan detrás de "Filtrar" (`expanded`).
 */
const props = defineProps<{
  categories: readonly Category[]
  expanded: boolean
}>()

const filter = defineModel<ProductFilter>('filter', { required: true })
const category = defineModel<string>('category', { required: true })

const categoryOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Todas las categorías' },
  ...props.categories.map((item) => ({ value: String(item.id), label: item.name })),
  { value: 'sin', label: 'Sin categoría' },
])
</script>

<template>
  <aside
    id="filtros-catalogo"
    aria-label="Filtros del catálogo"
    :class="[
      expanded ? 'flex' : 'hidden',
      'flex-col gap-gutter-md md:flex xl:rounded-xl xl:border xl:border-outline-variant xl:bg-surface xl:p-gutter-lg xl:shadow-sm',
    ]"
  >
    <h2 class="hidden font-headline text-title-md font-bold text-primary xl:block">Filtrar por estado</h2>
    <div role="group" aria-label="Estado del producto" class="flex gap-gutter-sm overflow-x-auto pb-1 xl:flex-col xl:overflow-visible xl:pb-0">
      <button
        v-for="value in PRODUCT_FILTERS"
        :key="value"
        type="button"
        :aria-pressed="filter === value"
        :class="[
          'min-h-11 shrink-0 cursor-pointer rounded-full px-gutter-md py-1.5 font-label text-label-md font-semibold',
          'transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          'xl:w-full xl:rounded-md xl:text-left',
          filter === value
            ? 'bg-primary text-on-primary'
            : 'border border-outline bg-surface text-on-surface hover:bg-accent',
        ]"
        @click="filter = value"
      >
        {{ FILTER_LABELS[value] }}
      </button>
    </div>
    <SelectField v-model="category" label="Categoría" name="categoria" :options="categoryOptions" class="sm:max-w-xs xl:max-w-none" />
  </aside>
</template>
