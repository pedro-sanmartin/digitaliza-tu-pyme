<script setup lang="ts">
import { computed } from 'vue'
import { formatCLP, formatNumber } from '@/shared/lib/format'
import { AppCard } from '@/shared/ui'
import type { DashboardDay } from '../api/dashboard.api'
import { barHeights, longDay, ordersLabel, shortDay, weekTotal } from '../lib/dashboard'

/**
 * "Ventas de la semana" (decisión 4): barras con HTML y tokens, sin librería de gráficos. La parte
 * visual se oculta a los lectores de pantalla; los montos están en la tabla accesible.
 */
const props = defineProps<{ week: DashboardDay[] }>()

const heights = computed(() => barHeights(props.week))
const total = computed(() => weekTotal(props.week))
const lastIndex = computed(() => props.week.length - 1)
</script>

<template>
  <AppCard as="section" aria-labelledby="week-sales-title">
    <template #header>
      <div class="flex flex-col">
        <h2 id="week-sales-title" class="font-headline text-title-lg text-on-surface">Ventas de la semana</h2>
        <p class="font-body text-body-sm text-on-surface-variant">Últimos 7 días</p>
      </div>
      <p class="text-right font-body text-body-sm text-on-surface-variant">
        Total
        <span class="block font-mono text-title-md font-semibold text-on-surface tabular-nums">{{ formatCLP(total) }}</span>
      </p>
    </template>

    <p v-if="total === 0" class="flex flex-1 items-center justify-center py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
      Todavía no tienes ventas en los últimos 7 días.
    </p>
    <div v-else class="flex min-h-48 flex-1 items-stretch gap-gutter-sm" aria-hidden="true" data-week-chart>
      <div
        v-for="(day, index) in week"
        :key="day.date"
        class="flex min-w-0 flex-1 flex-col items-center justify-end gap-gutter-xs"
        :title="`${longDay(day.date)}: ${formatCLP(day.totalClp)}`"
      >
        <div class="flex w-full flex-1 items-end justify-center">
          <div
            :class="[
              'w-full max-w-12 rounded-t-sm',
              day.totalClp === 0
                ? 'h-0.5 bg-outline-variant'
                : index === lastIndex
                  ? 'bg-primary'
                  : 'bg-primary/45',
            ]"
            :style="day.totalClp > 0 ? { height: `${heights[index]}%` } : undefined"
            data-bar
          ></div>
        </div>
        <span
          :class="[
            'font-label text-label-sm',
            index === lastIndex ? 'font-semibold text-on-surface' : 'text-on-surface-variant',
          ]"
        >
          {{ index === lastIndex ? 'Hoy' : shortDay(day.date) }}
        </span>
      </div>
    </div>

    <!-- sr-only no achica una <table>: va en un contenedor (si no, desborda en móvil). -->
    <div class="sr-only">
      <table>
        <caption>Ventas de los últimos 7 días</caption>
        <thead>
          <tr>
            <th scope="col">Día</th>
            <th scope="col">Ventas</th>
            <th scope="col">Pedidos</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(day, index) in week" :key="day.date">
            <th scope="row">{{ index === lastIndex ? `Hoy, ${longDay(day.date)}` : longDay(day.date) }}</th>
            <td>{{ formatCLP(day.totalClp) }}</td>
            <td>{{ day.orders === 0 ? 'Sin pedidos' : ordersLabel(day.orders) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{{ formatCLP(total) }}</td>
            <td>{{ formatNumber(week.reduce((sum, day) => sum + day.orders, 0)) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </AppCard>
</template>
