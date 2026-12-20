<script setup lang="ts">
import { ArrowRight, Eye } from '@lucide/vue'
import { formatCLP } from '@/shared/lib/format'
import { StatusChip } from '@/shared/ui'
import type { OrderListItem, TargetStatus } from '../api/orders.api'
import { formatOrderDateTime, linesSummary, nextAction } from '../lib/orders'

/**
 * Lista del mockup P6 (spec 3A-2, alcance 2): tabla en escritorio ancho y tarjetas en móvil y
 * tablet. Cada pedido tiene el botón de su siguiente paso y "Ver detalle"; entregados y cancelados,
 * solo el detalle.
 */
defineProps<{
  items: readonly OrderListItem[]
  /** Pedido con un cambio de estado en curso: sus botones se desactivan. */
  busyId?: string | null
}>()
const emit = defineEmits<{ action: [order: OrderListItem, target: TargetStatus]; open: [order: OrderListItem] }>()

function advance(order: OrderListItem): void {
  const next = nextAction(order.status)
  if (next) emit('action', order, next.target)
}

const actionBase =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-gutter-xs rounded-md px-gutter-md font-label text-label-md font-semibold whitespace-nowrap transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60'
const primaryClasses = [actionBase, 'bg-primary text-on-primary hover:opacity-90']
const detailClasses = [actionBase, 'border border-outline bg-surface text-primary hover:bg-accent']
</script>

<template>
  <div>
    <!-- Tabla en escritorio ancho (desde 1280 px): con menos ancho las acciones no caben. -->
    <div class="hidden overflow-hidden rounded-lg border border-outline-variant bg-surface shadow-sm xl:block">
      <table class="w-full border-collapse text-left">
        <caption class="sr-only">Tus pedidos, del más nuevo al más antiguo</caption>
        <thead class="bg-surface-container">
          <tr class="font-label text-label-md text-on-surface-variant">
            <th scope="col" class="px-gutter-md py-gutter-sm font-semibold">Pedido</th>
            <th scope="col" class="px-gutter-md py-gutter-sm font-semibold">Cliente</th>
            <th scope="col" class="px-gutter-md py-gutter-sm font-semibold">Productos</th>
            <th scope="col" class="px-gutter-md py-gutter-sm text-right font-semibold">Total</th>
            <th scope="col" class="px-gutter-md py-gutter-sm font-semibold">Estado</th>
            <th scope="col" class="px-gutter-md py-gutter-sm text-right font-semibold">Acciones</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-for="order in items" :key="order.id" class="font-body text-body-md text-on-surface">
            <th scope="row" class="px-gutter-md py-gutter-sm text-left font-normal">
              <span class="block font-mono text-label-lg">{{ order.orderCode }}</span>
              <span class="block font-body text-body-sm whitespace-nowrap text-on-surface-variant">
                {{ formatOrderDateTime(order.createdAt) }}
              </span>
            </th>
            <td class="px-gutter-md py-gutter-sm break-words">{{ order.customerName }}</td>
            <td class="px-gutter-md py-gutter-sm text-on-surface-variant">{{ linesSummary(order.lines) }}</td>
            <td class="px-gutter-md py-gutter-sm text-right font-mono whitespace-nowrap tabular-nums">{{ formatCLP(order.totalClp) }}</td>
            <td class="px-gutter-md py-gutter-sm"><StatusChip kind="order" :status="order.status" /></td>
            <td class="px-gutter-md py-gutter-sm">
              <div class="flex flex-wrap items-center justify-end gap-gutter-xs min-[1400px]:flex-nowrap">
                <button
                  v-if="nextAction(order.status)"
                  type="button"
                  :class="primaryClasses"
                  :disabled="busyId === order.id"
                  :aria-label="`${nextAction(order.status)?.label} pedido ${order.orderCode}`"
                  @click="advance(order)"
                >
                  {{ nextAction(order.status)?.label }}
                </button>
                <button
                  type="button"
                  :class="detailClasses"
                  :aria-label="`Ver detalle del pedido ${order.orderCode}`"
                  :data-order-open="order.id"
                  @click="emit('open', order)"
                >
                  <Eye class="size-4" aria-hidden="true" />
                  Detalle
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Tarjetas en móvil y tablet (dos columnas desde 768 px) -->
    <ul class="grid grid-cols-1 gap-gutter-sm md:grid-cols-2 xl:hidden" aria-label="Tus pedidos">
      <li
        v-for="order in items"
        :key="order.id"
        class="flex flex-col gap-gutter-sm rounded-lg border border-outline-variant bg-surface p-gutter-md shadow-sm"
      >
        <div class="flex items-start justify-between gap-gutter-sm">
          <div class="flex min-w-0 flex-col">
            <span class="font-mono text-label-lg text-on-surface">{{ order.orderCode }}</span>
            <h3 class="font-label text-label-lg break-words text-on-surface">{{ order.customerName }}</h3>
            <span class="font-body text-body-sm text-on-surface-variant">{{ formatOrderDateTime(order.createdAt) }}</span>
          </div>
          <StatusChip kind="order" :status="order.status" />
        </div>
        <p class="font-body text-body-md text-on-surface-variant">{{ linesSummary(order.lines) }}</p>
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
          <span class="font-mono text-title-md text-on-surface tabular-nums">{{ formatCLP(order.totalClp) }}</span>
          <div class="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              :class="detailClasses"
              :aria-label="`Ver detalle del pedido ${order.orderCode}`"
              :data-order-open="order.id"
              @click="emit('open', order)"
            >
              Detalle
            </button>
            <button
              v-if="nextAction(order.status)"
              type="button"
              :class="primaryClasses"
              :disabled="busyId === order.id"
              :aria-label="`${nextAction(order.status)?.label} pedido ${order.orderCode}`"
              @click="advance(order)"
            >
              {{ nextAction(order.status)?.label }}
              <ArrowRight class="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>
