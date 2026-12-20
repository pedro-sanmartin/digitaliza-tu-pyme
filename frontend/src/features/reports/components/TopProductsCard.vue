<script setup lang="ts">
import { computed } from 'vue'
import { formatCLP } from '@/shared/lib/format'
import { AppCard } from '@/shared/ui'
import type { SalesReport } from '../api/reports.api'
import { rankingWidths, unitsLabel } from '../lib/reports'

/** "Productos más vendidos" (mockup P7): hasta 5, por unidades, con una barra proporcional decorativa. */
const props = defineProps<{ products: SalesReport['topProducts'] }>()

const widths = computed(() => rankingWidths(props.products))
</script>

<template>
  <AppCard as="section" aria-labelledby="top-products-title" class="break-inside-avoid">
    <template #header>
      <h2 id="top-products-title" class="font-headline text-title-lg text-on-surface">Productos más vendidos</h2>
    </template>

    <p v-if="products.length === 0" class="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
      Todavía no vendes productos en este período.
    </p>
    <ol v-else class="flex flex-col gap-gutter-md" aria-label="Productos más vendidos">
      <li v-for="(product, index) in products" :key="product.productId" class="flex flex-col gap-gutter-xs" data-top-product>
        <div class="flex items-baseline gap-gutter-sm">
          <span class="font-mono text-label-md text-on-surface-variant tabular-nums" aria-hidden="true">{{ index + 1 }}.</span>
          <span class="flex min-w-0 flex-col">
            <span class="break-words font-body text-body-md text-on-surface">{{ product.name }}</span>
            <span class="font-body text-body-sm text-on-surface-variant">
              <span class="font-semibold text-on-surface">{{ unitsLabel(product.units) }}</span> · {{ formatCLP(product.totalClp) }}
            </span>
          </span>
        </div>
        <div class="h-2 w-full rounded-full bg-surface-container print:border print:border-outline" aria-hidden="true">
          <div class="h-2 rounded-full bg-primary/70" :style="{ width: `${widths[index]}%` }"></div>
        </div>
      </li>
    </ol>
  </AppCard>
</template>
