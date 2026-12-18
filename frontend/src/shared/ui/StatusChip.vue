<script setup lang="ts">
import { computed } from 'vue'
import { CircleCheck, CircleDot, CircleX, PackageOpen, TriangleAlert, Truck } from '@lucide/vue'
import type { IconComponent, OrderStatus, StockStatus } from './types'

interface ChipStyle {
  label: string
  icon: IconComponent
  classes: string
}

const props = defineProps<{
  kind: 'stock' | 'order'
  status: StockStatus | OrderStatus
  /** Texto en lugar del predeterminado (p. ej. "Disponible" o "Stock bajo: 3" en el catálogo). */
  label?: string
}>()

/*
 * El estado se comunica con icono + texto, no solo con color (WCAG 1.4.1).
 * Todas las combinaciones son tokens con contraste AA (texto ≥ 4.5:1).
 * "En preparación" y "Stock bajo" no usan el ámbar de los mockups porque no es token (propuesta D-26).
 */
const ORDER: Record<OrderStatus, ChipStyle> = {
  nuevo: { label: 'Nuevo', icon: CircleDot, classes: 'bg-secondary text-on-secondary' },
  en_preparacion: {
    label: 'En preparación',
    icon: PackageOpen,
    classes: 'bg-primary-container text-on-primary-container',
  },
  despachado: { label: 'Despachado', icon: Truck, classes: 'bg-accent text-on-accent' },
  entregado: {
    label: 'Entregado',
    icon: CircleCheck,
    classes: 'bg-secondary-container text-on-secondary-container',
  },
  cancelado: {
    label: 'Cancelado',
    icon: CircleX,
    classes: 'bg-surface-container-high text-on-surface-variant',
  },
}

const STOCK: Record<StockStatus, ChipStyle> = {
  normal: {
    label: 'Normal',
    icon: CircleCheck,
    classes: 'bg-secondary-container text-on-secondary-container',
  },
  bajo: { label: 'Stock bajo', icon: TriangleAlert, classes: 'bg-surface text-error border border-error' },
  agotado: { label: 'Agotado', icon: CircleX, classes: 'bg-error text-on-error' },
}

function isOrderStatus(value: string): value is OrderStatus {
  return value in ORDER
}

function isStockStatus(value: string): value is StockStatus {
  return value in STOCK
}

const chip = computed<ChipStyle | undefined>(() => {
  if (props.kind === 'order' && isOrderStatus(props.status)) return ORDER[props.status]
  if (props.kind === 'stock' && isStockStatus(props.status)) return STOCK[props.status]
  return undefined
})

if (import.meta.env.DEV && !chip.value) {
  console.warn(`[StatusChip] estado "${props.status}" no válido para kind="${props.kind}"`)
}
</script>

<template>
  <span
    v-if="chip"
    :class="[
      'inline-flex items-center gap-gutter-xs whitespace-nowrap rounded-full px-gutter-md py-1 font-label text-label-sm font-semibold',
      chip.classes,
    ]"
  >
    <component :is="chip.icon" class="size-4 shrink-0" aria-hidden="true" />
    <span>{{ label ?? chip.label }}</span>
  </span>
</template>
