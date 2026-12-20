<script setup lang="ts">
import { computed } from 'vue'
import { formatCLP } from '@/shared/lib/format'
import { AppCard, SalesBarChart, type SalesBar } from '@/shared/ui'
import type { DashboardDay } from '../api/dashboard.api'
import { longDay, shortDay, weekTotal } from '../lib/dashboard'

/**
 * "Ventas de la semana" (decisión 4 de 2C-1). Las barras son el componente compartido `SalesBarChart`
 * (spec 3C-2, decisión 2), con hoy destacado.
 */
const props = defineProps<{ week: DashboardDay[] }>()

const total = computed(() => weekTotal(props.week))
const bars = computed<SalesBar[]>(() =>
  props.week.map((day, index) => {
    const today = index === props.week.length - 1
    return {
      key: day.date,
      label: today ? 'Hoy' : shortDay(day.date),
      longLabel: today ? `Hoy, ${longDay(day.date)}` : longDay(day.date),
      totalClp: day.totalClp,
      orders: day.orders,
      highlight: today,
    }
  }),
)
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

    <SalesBarChart
      :bars="bars"
      caption="Ventas de los últimos 7 días"
      empty-text="Todavía no tienes ventas en los últimos 7 días."
    />
  </AppCard>
</template>
