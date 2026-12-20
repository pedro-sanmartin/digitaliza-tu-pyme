<script setup lang="ts">
import { computed } from 'vue'
import { barHeights, showsLabel } from '../lib/charts'
import { formatCLP, formatNumber } from '../lib/format'

/**
 * Barras de ventas (D-13): HTML y tokens, sin librería de gráficos. Lo usan el Inicio (7 días, spec 2C-1)
 * y Reportes (día, semana o mes, spec 3C-2). La parte visual se oculta a los lectores de pantalla: los
 * montos están en la tabla accesible.
 */
export interface SalesBar {
  key: string
  /** Bajo la barra: "Lun", "14", "7–13 dic", "Nov". */
  label: string
  /** En la tabla accesible y el `title`: "lunes 14 de diciembre". */
  longLabel: string
  totalClp: number
  orders: number
  /** Barra destacada (p. ej. hoy). */
  highlight?: boolean
}

const props = withDefaults(
  defineProps<{
    bars: SalesBar[]
    caption: string
    emptyText: string
    /** Encabezado de la primera columna de la tabla accesible. */
    periodHeader?: string
  }>(),
  { periodHeader: 'Día' },
)

const heights = computed(() => barHeights(props.bars))
const total = computed(() => props.bars.reduce((sum, bar) => sum + bar.totalClp, 0))
const orders = computed(() => props.bars.reduce((sum, bar) => sum + bar.orders, 0))
const ordersText = (count: number): string =>
  count === 0 ? 'Sin pedidos' : `${formatNumber(count)} ${count === 1 ? 'pedido' : 'pedidos'}`
</script>

<template>
  <div class="flex flex-1 flex-col">
    <p v-if="total === 0" class="flex flex-1 items-center justify-center py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
      {{ emptyText }}
    </p>
    <div
      v-else
      :class="['flex min-h-48 flex-1 items-stretch', bars.length > 12 ? 'gap-0.5 sm:gap-gutter-xs' : 'gap-gutter-sm']"
      aria-hidden="true"
      data-bar-chart
    >
      <div
        v-for="(bar, index) in bars"
        :key="bar.key"
        class="flex min-w-0 flex-1 flex-col items-center justify-end gap-gutter-xs"
        :title="`${bar.longLabel}: ${formatCLP(bar.totalClp)}`"
      >
        <div class="flex w-full flex-1 items-end justify-center">
          <div
            :class="[
              'w-full max-w-12 rounded-t-sm print:border print:border-on-surface',
              bar.totalClp === 0 ? 'h-0.5 bg-outline-variant' : bar.highlight ? 'bg-primary' : 'bg-primary/45',
            ]"
            :style="bar.totalClp > 0 ? { height: `${heights[index]}%` } : undefined"
            data-bar
          ></div>
        </div>
        <span
          :class="[
            'h-4 max-w-full truncate font-label text-label-sm whitespace-nowrap',
            bar.highlight ? 'font-semibold text-on-surface' : 'text-on-surface-variant',
          ]"
        >
          {{ showsLabel(index, bars.length) ? bar.label : '' }}
        </span>
      </div>
    </div>

    <!-- sr-only no achica una <table>: va en un contenedor (si no, desborda en móvil). -->
    <div class="sr-only">
      <table>
        <caption>{{ caption }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ periodHeader }}</th>
            <th scope="col">Ventas</th>
            <th scope="col">Pedidos</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="bar in bars" :key="bar.key">
            <th scope="row">{{ bar.longLabel }}</th>
            <td>{{ formatCLP(bar.totalClp) }}</td>
            <td>{{ ordersText(bar.orders) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{{ formatCLP(total) }}</td>
            <td>{{ formatNumber(orders) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>
