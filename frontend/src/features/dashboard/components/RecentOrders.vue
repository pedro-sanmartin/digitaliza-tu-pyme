<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ArrowRight } from '@lucide/vue'
import { formatCLP } from '@/shared/lib/format'
import { AppCard, StatusChip } from '@/shared/ui'
import type { DashboardOrder } from '../api/dashboard.api'
import { formatOrderDate, orderSummary } from '../lib/dashboard'

/** "Últimos pedidos" (mockup P3): el cliente abreviado, el resumen, el monto y el estado. */
defineProps<{ orders: DashboardOrder[] }>()
</script>

<template>
  <AppCard as="section" aria-labelledby="recent-orders-title">
    <template #header>
      <h2 id="recent-orders-title" class="font-headline text-title-lg text-on-surface">Últimos pedidos</h2>
      <RouterLink
        :to="{ name: 'pedidos' }"
        class="inline-flex min-h-11 items-center gap-1 rounded-sm font-label text-label-md font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        Ver todos <span class="sr-only">los pedidos</span>
        <ArrowRight class="size-4" aria-hidden="true" />
      </RouterLink>
    </template>

    <p v-if="orders.length === 0" class="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
      Todavía no tienes pedidos. Comparte tu catálogo para recibir los primeros.
    </p>
    <!-- 5A-2 (ajuste 5): en escritorio los pedidos se reparten el alto de la tarjeta. -->
    <ul v-else class="flex flex-col divide-y divide-outline-variant xl:flex-1" data-recent-orders>
      <li v-for="order in orders" :key="order.id" class="py-gutter-xs first:pt-0 last:pb-0 xl:flex xl:flex-1 xl:flex-col xl:justify-center">
        <!-- Cada pedido abre su detalle en Pedidos (decisión 3 de 3A-2). -->
        <RouterLink
          :to="{ name: 'pedidos', query: { pedido: order.id } }"
          class="-mx-gutter-xs flex min-h-11 items-center justify-between gap-gutter-md rounded-md px-gutter-xs py-gutter-xs transition-colors duration-state-change ease-state-change hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
        >
          <div class="flex min-w-0 flex-col">
            <span class="font-body text-body-md text-on-surface">{{ orderSummary(order) }}</span>
            <span class="font-body text-body-sm text-on-surface-variant">
              <span class="font-mono text-mono-sm">{{ order.orderCode }}</span> · {{ formatOrderDate(order.createdAt) }}
            </span>
          </div>
          <div class="flex shrink-0 flex-col items-end gap-gutter-xs">
            <span class="font-mono text-label-lg text-on-surface tabular-nums">{{ formatCLP(order.totalClp) }}</span>
            <StatusChip kind="order" :status="order.status" />
          </div>
        </RouterLink>
      </li>
    </ul>
  </AppCard>
</template>
