<script setup lang="ts">
import { History } from '@lucide/vue'
import { AppButton, SkeletonBlock } from '@/shared/ui'
import { MOVEMENT_LABELS, formatMovementDate, signedQuantity } from '../lib/inventory'
import { useMovements } from '../queries'

/** Últimos 20 movimientos del producto (decisión 3 de 2B-1), del más nuevo al más antiguo. */
const props = defineProps<{ productId: string | null }>()
const { data, isPending, isError, isFetching, refetch } = useMovements(() => props.productId)
</script>

<template>
  <div class="flex flex-col gap-gutter-sm" :aria-busy="isFetching">
    <SkeletonBlock v-if="isPending" :lines="4" label="Cargando historial…" />
    <div v-else-if="isError" role="alert" class="flex flex-col items-start gap-gutter-sm font-body text-body-sm text-error">
      No pudimos cargar el historial.
      <AppButton variant="secondary" :disabled="isFetching" @click="refetch()">Reintentar</AppButton>
    </div>
    <p
      v-else-if="data && data.movements.length === 0"
      class="flex items-center gap-gutter-sm font-body text-body-md text-on-surface-variant"
    >
      <History class="size-5" aria-hidden="true" />
      Este producto todavía no tiene movimientos.
    </p>
    <template v-else-if="data">
      <p class="font-body text-body-sm text-on-surface-variant">Últimos {{ data.movements.length }} movimientos</p>
      <ol class="flex max-h-72 flex-col divide-y divide-outline-variant overflow-y-auto" aria-label="Movimientos del producto">
        <li v-for="movement in data.movements" :key="movement.id" class="flex items-start justify-between gap-gutter-md py-gutter-sm">
          <div class="flex min-w-0 flex-col">
            <span class="font-label text-label-md text-on-surface">{{ MOVEMENT_LABELS[movement.type] }}</span>
            <span v-if="movement.reason" class="font-body text-body-sm break-words text-on-surface-variant">{{ movement.reason }}</span>
            <time :datetime="movement.createdAt" class="font-body text-label-sm text-on-surface-variant">
              {{ formatMovementDate(movement.createdAt) }}
            </time>
          </div>
          <span
            :class="[
              'shrink-0 font-label text-label-lg tabular-nums',
              movement.quantity > 0 ? 'text-on-surface' : 'text-error',
            ]"
          >
            <span class="sr-only">{{ movement.quantity > 0 ? 'Suma' : 'Resta' }}</span>
            {{ signedQuantity(movement.quantity) }}
          </span>
        </li>
      </ol>
    </template>
  </div>
</template>
