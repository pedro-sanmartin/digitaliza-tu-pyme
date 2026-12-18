<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { EyeOff, ImageOff, Pencil, Trash2 } from '@lucide/vue'
import { formatCLP } from '@/shared/lib/format'
import { AppBadge, StatusChip, type StockStatus } from '@/shared/ui'
import type { ProductListItem } from '../api/catalog.api'

/** Tarjeta del mockup P4: foto, estado del stock (RB-03), nombre, precio y acciones. */
const props = defineProps<{ product: ProductListItem }>()
defineEmits<{ delete: [product: ProductListItem] }>()

const chip = computed<{ status: StockStatus; label: string }>(() => {
  const { status, current } = props.product.stock
  if (status === 'agotado') return { status: 'agotado', label: 'Agotado' }
  if (status === 'stock_bajo') return { status: 'bajo', label: `Stock bajo: ${current}` }
  return { status: 'normal', label: 'Disponible' }
})
</script>

<template>
  <article
    class="flex h-full flex-col justify-between gap-gutter-sm rounded-lg border border-outline-variant bg-surface p-gutter-sm shadow-sm md:p-gutter-md"
  >
    <div class="flex flex-col gap-gutter-sm">
      <div class="relative overflow-hidden rounded-md bg-surface-container">
        <img
          v-if="product.imageUrl"
          :src="product.imageUrl"
          :alt="product.name"
          loading="lazy"
          class="h-28 w-full object-cover md:h-36"
        />
        <div v-else class="flex h-28 w-full items-center justify-center text-on-surface-variant md:h-36">
          <ImageOff class="size-8" aria-hidden="true" />
          <span class="sr-only">Sin foto</span>
        </div>
        <StatusChip kind="stock" :status="chip.status" :label="chip.label" class="absolute top-2 right-2 shadow-sm" />
      </div>
      <div class="flex flex-col gap-gutter-xs px-1">
        <h3 class="font-headline text-title-md break-words text-on-surface">{{ product.name }}</h3>
        <p class="font-label text-label-md font-semibold text-primary tabular-nums">{{ formatCLP(product.priceClp) }}</p>
        <div v-if="!product.published || product.category" class="flex flex-wrap gap-gutter-xs">
          <AppBadge v-if="!product.published" size="md" :icon="EyeOff">Oculto</AppBadge>
          <AppBadge v-if="product.category" size="md" tone="info">{{ product.category.name }}</AppBadge>
        </div>
      </div>
    </div>
    <div class="flex items-center justify-end gap-1">
      <RouterLink
        :to="{ name: 'producto-editar', params: { id: product.id } }"
        :aria-label="`Editar ${product.name}`"
        class="inline-flex size-11 items-center justify-center rounded-md text-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Pencil class="size-5" aria-hidden="true" />
      </RouterLink>
      <button
        type="button"
        :aria-label="`Eliminar ${product.name}`"
        class="inline-flex size-11 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-surface-container hover:text-error focus-visible:outline-2 focus-visible:outline-primary"
        @click="$emit('delete', product)"
      >
        <Trash2 class="size-5" aria-hidden="true" />
      </button>
    </div>
  </article>
</template>
