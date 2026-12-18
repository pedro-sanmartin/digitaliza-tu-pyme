<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '@/app/http'
import { formatNumber } from '@/shared/lib/format'
import { AppButton, AppDialog } from '@/shared/ui'
import { inventoryApi, type InventoryItem } from '../api/inventory.api'
import { parseMinimum } from '../lib/inventory'
import { invalidateInventory } from '../queries'

/**
 * "Configurar alertas" (decisión 3.a de 2B-2): el stock mínimo de los productos de la página,
 * editable fila por fila. Cada fila se guarda sola y avisa "Guardado".
 */
const props = defineProps<{ items: readonly InventoryItem[] }>()
const open = defineModel<boolean>('open', { default: false })

interface Row {
  value: string
  saved: number
  error?: string
  status: 'idle' | 'saving' | 'saved'
}

const queryClient = useQueryClient()
const rows = ref<Record<string, Row>>({})
/** Copia al abrir: guardar un mínimo puede sacar el producto del filtro, pero la fila se queda. */
const shown = ref<InventoryItem[]>([])

function load(): void {
  shown.value = [...props.items]
  rows.value = Object.fromEntries(
    props.items.map((item) => [
      item.productId,
      { value: String(item.stock.minimum), saved: item.stock.minimum, status: 'idle' } satisfies Row,
    ]),
  )
}

watch(open, (value) => {
  if (value) load()
})
// Abierto antes de que cargue la lista: se llena cuando llegan los productos.
watch(
  () => props.items,
  () => {
    if (open.value && shown.value.length === 0) load()
  },
)

function edit(productId: string, value: string): void {
  const row = rows.value[productId]
  if (!row) return
  row.value = value
  row.status = 'idle'
  row.error = undefined
}

function onInput(productId: string, event: Event): void {
  if (event.target instanceof HTMLInputElement) edit(productId, event.target.value)
}

async function save(item: InventoryItem): Promise<void> {
  const row = rows.value[item.productId]
  if (!row || row.status === 'saving') return
  const result = parseMinimum(row.value)
  if ('error' in result) {
    row.error = result.error
    return
  }
  row.error = undefined
  row.status = 'saving'
  try {
    const updated = await inventoryApi.setMinimum(item.productId, result.value)
    row.saved = updated.stock.minimum
    row.value = String(updated.stock.minimum)
    row.status = 'saved'
    await invalidateInventory(queryClient)
  } catch (cause) {
    row.status = 'idle'
    row.error =
      cause instanceof ApiError && cause.status < 500
        ? (cause.fieldError('minimumStock') ?? cause.detail)
        : 'No pudimos guardar. Intenta nuevamente.'
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="Configurar alertas"
    description="Te avisamos cuando el stock de un producto llega a su mínimo. Ajusta el mínimo de cada uno y guárdalo."
  >
    <p v-if="shown.length === 0" class="font-body text-body-md text-on-surface-variant">No hay productos en esta vista.</p>
    <ul v-else class="flex max-h-[60dvh] flex-col divide-y divide-outline-variant overflow-y-auto">
      <li v-for="item in shown" :key="item.productId" class="py-gutter-sm">
        <form
          v-if="rows[item.productId]"
          class="flex flex-col gap-gutter-xs"
          novalidate
          @submit.prevent="save(item)"
        >
          <!-- Etiqueta a todo el ancho y, debajo, campo y botón alineados aunque el nombre sea largo. -->
          <label :for="`minimo-${item.productId}`" class="font-label text-label-md break-words text-on-surface">
            Mínimo de {{ item.name }}
          </label>
          <div class="flex items-center gap-gutter-sm">
            <input
              :id="`minimo-${item.productId}`"
              :value="rows[item.productId]?.value ?? ''"
              :name="`minimo-${item.productId}`"
              inputmode="numeric"
              autocomplete="off"
              :aria-invalid="rows[item.productId]?.error ? 'true' : undefined"
              :aria-describedby="`minimo-${item.productId}-ayuda`"
              :class="[
                'min-h-11 w-full min-w-0 flex-1 rounded-md border bg-surface px-gutter-md font-body text-body-md text-on-surface',
                'transition-[border-color,box-shadow] duration-state-change ease-state-change focus:ring-2 focus:outline-none',
                rows[item.productId]?.error ? 'border-error focus:ring-error' : 'border-outline focus:border-primary focus:ring-primary',
              ]"
              @input="onInput(item.productId, $event)"
            />
            <AppButton
              type="submit"
              variant="secondary"
              class="shrink-0"
              :aria-label="`Guardar mínimo de ${item.name}`"
              :disabled="rows[item.productId]?.status === 'saving'"
            >
              {{ rows[item.productId]?.status === 'saving' ? 'Guardando…' : 'Guardar' }}
            </AppButton>
          </div>
          <p :id="`minimo-${item.productId}-ayuda`" class="font-body text-body-sm text-on-surface-variant">
            Stock actual: {{ formatNumber(item.stock.current) }}
            <span v-if="rows[item.productId]?.error" class="block text-error">{{ rows[item.productId]?.error }}</span>
          </p>
          <p class="font-body text-body-sm text-on-surface" aria-live="polite">
            {{ rows[item.productId]?.status === 'saved' ? 'Guardado' : '' }}
          </p>
        </form>
      </li>
    </ul>
    <template #actions>
      <AppButton variant="secondary" @click="open = false">Listo</AppButton>
    </template>
  </AppDialog>
</template>
