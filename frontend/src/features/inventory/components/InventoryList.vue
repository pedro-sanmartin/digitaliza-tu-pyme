<script setup lang="ts">
import { EyeOff, ImageOff, PackagePlus, Pencil } from '@lucide/vue'
import { formatNumber } from '@/shared/lib/format'
import { AppBadge, StatusChip } from '@/shared/ui'
import type { InventoryItem } from '../api/inventory.api'
import { CHIP_STATUS, FILTER_LABELS } from '../lib/inventory'
import type { StockTab } from './StockDialog.vue'

/**
 * Lista del mockup P5 (spec 2B-2, alcance 2): tabla desde tablet y tarjetas en móvil. Lo urgente
 * viene primero desde la API. "Reponer" solo aparece con stock bajo o agotado.
 */
defineProps<{ items: readonly InventoryItem[] }>()
const emit = defineEmits<{ open: [item: InventoryItem, tab: StockTab] }>()

const needsRestock = (item: InventoryItem) => item.stock.status !== 'disponible'
const restockLabel = (item: InventoryItem) => (item.stock.status === 'agotado' ? 'Reponer urgente' : 'Reponer')

const actionBase =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-gutter-xs rounded-md font-label text-label-md font-semibold transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const restockClasses = (item: InventoryItem) => [
  actionBase,
  'px-gutter-md',
  item.stock.status === 'agotado' ? 'bg-error text-on-error hover:opacity-90' : 'bg-primary text-on-primary hover:opacity-90',
]
const editClasses = [actionBase, 'size-11 text-on-surface-variant hover:bg-surface-container']
</script>

<template>
  <div>
    <!-- Tabla desde tablet -->
    <div class="hidden overflow-hidden rounded-lg border border-outline-variant bg-surface shadow-sm md:block">
      <table class="w-full border-collapse text-left">
        <caption class="sr-only">Stock de tus productos, primero los que necesitan reposición</caption>
        <thead class="bg-surface-container">
          <tr class="font-label text-label-md text-on-surface-variant">
            <th scope="col" class="px-gutter-md py-gutter-sm font-semibold">Producto</th>
            <th scope="col" class="px-gutter-md py-gutter-sm text-right font-semibold">Stock actual</th>
            <th scope="col" class="px-gutter-md py-gutter-sm text-right font-semibold">Stock mínimo</th>
            <th scope="col" class="px-gutter-md py-gutter-sm font-semibold">Estado</th>
            <th scope="col" class="px-gutter-md py-gutter-sm text-right font-semibold">Acciones</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-for="item in items" :key="item.productId" class="font-body text-body-md text-on-surface">
            <th scope="row" class="px-gutter-md py-gutter-sm text-left font-normal">
              <div class="flex items-center gap-gutter-sm">
                <img v-if="item.imageUrl" :src="item.imageUrl" alt="" loading="lazy" class="size-10 shrink-0 rounded-md object-cover" />
                <span v-else class="inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-container text-on-surface-variant">
                  <ImageOff class="size-5" aria-hidden="true" />
                </span>
                <div class="flex min-w-0 flex-col">
                  <span class="font-label text-label-lg break-words">{{ item.name }}</span>
                  <span class="flex flex-wrap items-center gap-gutter-xs font-body text-body-sm text-on-surface-variant">
                    <span v-if="item.sku">SKU {{ item.sku }}</span>
                    <AppBadge v-if="!item.published" :icon="EyeOff">Oculto</AppBadge>
                  </span>
                </div>
              </div>
            </th>
            <td class="px-gutter-md py-gutter-sm text-right font-semibold tabular-nums">{{ formatNumber(item.stock.current) }}</td>
            <td class="px-gutter-md py-gutter-sm text-right tabular-nums text-on-surface-variant">{{ formatNumber(item.stock.minimum) }}</td>
            <td class="px-gutter-md py-gutter-sm">
              <StatusChip kind="stock" :status="CHIP_STATUS[item.stock.status]" :label="FILTER_LABELS[item.stock.status]" />
            </td>
            <td class="px-gutter-md py-gutter-sm">
              <div class="flex items-center justify-end gap-gutter-xs">
                <button
                  v-if="needsRestock(item)"
                  type="button"
                  :class="restockClasses(item)"
                  :aria-label="`${restockLabel(item)} ${item.name}`"
                  @click="emit('open', item, 'reponer')"
                >
                  <PackagePlus class="size-4" aria-hidden="true" />
                  {{ restockLabel(item) }}
                </button>
                <button
                  type="button"
                  :class="editClasses"
                  :aria-label="`Actualizar stock de ${item.name}`"
                  :data-stock-edit="item.productId"
                  @click="emit('open', item, needsRestock(item) ? 'reponer' : 'corregir')"
                >
                  <Pencil class="size-5" aria-hidden="true" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Tarjetas en móvil -->
    <ul class="flex flex-col gap-gutter-sm md:hidden" aria-label="Stock de tus productos">
      <li
        v-for="item in items"
        :key="item.productId"
        class="flex flex-col gap-gutter-sm rounded-lg border border-outline-variant bg-surface p-gutter-md shadow-sm"
      >
        <div class="flex items-start justify-between gap-gutter-sm">
          <div class="flex min-w-0 flex-col gap-gutter-xs">
            <h3 class="font-label text-label-lg break-words text-on-surface">{{ item.name }}</h3>
            <div class="flex flex-wrap items-center gap-gutter-xs">
              <StatusChip kind="stock" :status="CHIP_STATUS[item.stock.status]" :label="FILTER_LABELS[item.stock.status]" />
              <AppBadge v-if="!item.published" :icon="EyeOff">Oculto</AppBadge>
            </div>
          </div>
          <button
            type="button"
            :class="editClasses"
            :aria-label="`Actualizar stock de ${item.name}`"
            :data-stock-edit="item.productId"
            @click="emit('open', item, needsRestock(item) ? 'reponer' : 'corregir')"
          >
            <Pencil class="size-5" aria-hidden="true" />
          </button>
        </div>
        <div class="flex items-end justify-between gap-gutter-sm">
          <div class="flex flex-col">
            <span class="font-body text-body-sm text-on-surface-variant">Stock actual</span>
            <span class="font-headline text-headline-md text-on-surface tabular-nums">{{ formatNumber(item.stock.current) }}</span>
            <span class="font-body text-body-sm text-on-surface-variant">Mínimo: {{ formatNumber(item.stock.minimum) }}</span>
          </div>
          <button
            v-if="needsRestock(item)"
            type="button"
            :class="restockClasses(item)"
            :aria-label="`${restockLabel(item)} ${item.name}`"
            @click="emit('open', item, 'reponer')"
          >
            <PackagePlus class="size-4" aria-hidden="true" />
            {{ restockLabel(item) }}
          </button>
        </div>
      </li>
    </ul>
  </div>
</template>
