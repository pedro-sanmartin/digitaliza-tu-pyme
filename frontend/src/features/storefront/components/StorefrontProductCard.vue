<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import { ImageOff, Plus } from '@lucide/vue'
import { formatCLP } from '@/shared/lib/format'
import { AppButton, StatusChip } from '@/shared/ui'
import type { StorefrontProduct } from '../api/storefront.api'
import QuantityStepper from './QuantityStepper.vue'

/**
 * Producto de la vitrina (spec 3B-2, alcance 2): foto, nombre, descripción y precio. "Agregar" lo suma
 * al pedido y, ya agregado, cambia por el contador. Un agotado se ve pero no se puede agregar.
 */
const props = defineProps<{ product: StorefrontProduct; quantity: number }>()
const emit = defineEmits<{ increment: []; decrement: [] }>()

const card = useTemplateRef<HTMLElement>('card')

/**
 * "Agregar" y el contador se reemplazan entre sí: si el foco estaba en la tarjeta (o se perdió al quitar
 * el botón), pasa al "+" del contador o vuelve a "Agregar", para no dejar a quien usa teclado sin lugar.
 */
watch(
  () => props.quantity > 0,
  async (inCart, wasInCart) => {
    if (inCart === wasInCart) return
    const active = document.activeElement
    if (active && active !== document.body && !card.value?.contains(active)) return
    await nextTick()
    card.value?.querySelector<HTMLElement>(inCart ? '[data-step="increment"]' : '[data-add]')?.focus()
  },
)
</script>

<template>
  <article
    ref="card"
    class="flex h-full flex-col justify-between gap-gutter-sm rounded-lg border border-outline-variant bg-surface p-gutter-sm shadow-sm md:p-gutter-md"
  >
    <div class="flex flex-col gap-gutter-sm">
      <div class="relative overflow-hidden rounded-md bg-surface-container">
        <img
          v-if="product.imageUrl"
          :src="product.imageUrl"
          :alt="product.name"
          loading="lazy"
          class="h-32 w-full object-cover md:h-40"
        />
        <div v-else class="flex h-32 w-full items-center justify-center text-on-surface-variant md:h-40">
          <ImageOff class="size-8" aria-hidden="true" />
          <span class="sr-only">Sin foto</span>
        </div>
        <StatusChip
          v-if="!product.available"
          kind="stock"
          status="agotado"
          label="Agotado"
          class="absolute top-2 right-2 shadow-sm"
        />
      </div>
      <div class="flex flex-col gap-gutter-xs px-1">
        <h3 class="font-headline text-title-md break-words text-on-surface">{{ product.name }}</h3>
        <p v-if="product.description" class="line-clamp-2 font-body text-body-sm break-words text-on-surface-variant">
          {{ product.description }}
        </p>
        <p class="font-label text-label-lg font-semibold text-primary tabular-nums">{{ formatCLP(product.priceClp) }}</p>
      </div>
    </div>
    <QuantityStepper
      v-if="quantity > 0"
      :name="product.name"
      :quantity="quantity"
      @increment="emit('increment')"
      @decrement="emit('decrement')"
    />
    <AppButton
      v-else-if="product.available"
      variant="secondary"
      :icon="Plus"
      block
      :aria-label="`Agregar ${product.name}`"
      data-add
      @click="emit('increment')"
    >
      Agregar
    </AppButton>
    <AppButton v-else variant="secondary" block disabled :aria-label="`Agotado: ${product.name}`">Agotado</AppButton>
  </article>
</template>
