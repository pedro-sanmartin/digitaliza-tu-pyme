<script setup lang="ts">
import { Minus, Plus, Trash2 } from '@lucide/vue'
import { formatNumber } from '@/shared/lib/format'
import { MAX_ITEM_QUANTITY } from '../lib/cart'

/**
 * Cantidad de un producto en el pedido (spec 3B-2): "−" resta una unidad (con 1, lo quita del pedido)
 * y "+" suma una, hasta el máximo. Cada botón dice qué producto cambia.
 */
const props = withDefaults(defineProps<{ name: string; quantity: number; max?: number }>(), { max: MAX_ITEM_QUANTITY })
const emit = defineEmits<{ increment: []; decrement: [] }>()

const button =
  'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-primary transition-colors duration-state-change ease-state-change hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-on-surface-variant disabled:opacity-60 disabled:hover:bg-transparent'
</script>

<template>
  <div class="flex items-center justify-between gap-1 rounded-md border border-primary bg-surface">
    <button
      type="button"
      :class="button"
      :aria-label="quantity <= 1 ? `Quitar ${name} del pedido` : `Quitar una unidad de ${name}`"
      @click="emit('decrement')"
    >
      <component :is="quantity <= 1 ? Trash2 : Minus" class="size-5" aria-hidden="true" />
    </button>
    <span class="min-w-8 text-center font-label text-label-lg font-semibold text-on-surface tabular-nums">
      {{ formatNumber(props.quantity) }}<span class="sr-only"> de {{ name }} en tu pedido</span>
    </span>
    <button
      type="button"
      :class="button"
      :aria-label="`Agregar una unidad de ${name}`"
      data-step="increment"
      :disabled="quantity >= max"
      @click="emit('increment')"
    >
      <Plus class="size-5" aria-hidden="true" />
    </button>
  </div>
</template>
