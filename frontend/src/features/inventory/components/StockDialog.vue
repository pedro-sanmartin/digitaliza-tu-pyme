<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { ApiError } from '@/app/http'
import { formatNumber } from '@/shared/lib/format'
import { AppButton, AppDialog, InputField, StatusChip } from '@/shared/ui'
import { inventoryApi, type InventoryItem } from '../api/inventory.api'
import {
  CHIP_STATUS,
  FILTER_LABELS,
  parseMinimum,
  unitsLabel,
  validateAdjust,
  validateRestock,
  type Errors,
} from '../lib/inventory'
import { invalidateInventory } from '../queries'
import MovementHistory from './MovementHistory.vue'

/**
 * Diálogo del producto (decisión 1.a de 2B-2): pestañas Reponer, Corregir stock e Historial, y el
 * stock mínimo arriba. Guarda una copia local del ítem para mostrar el mínimo recién guardado.
 */
export type StockTab = 'reponer' | 'corregir' | 'historial'

const props = defineProps<{ item: InventoryItem | null; initialTab: StockTab }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ done: [message: string] }>()

const queryClient = useQueryClient()
const uid = useId()
const product = ref<InventoryItem | null>(null)
const tab = ref<StockTab>('reponer')

const restock = ref({ quantity: '', reason: '' })
const restockErrors = ref<Errors<'quantity' | 'reason'>>({})
const adjust = ref({ stock: '', reason: '' })
const adjustErrors = ref<Errors<'stock' | 'reason'>>({})
const minimum = ref('')
const minimumError = ref<string | undefined>()
const minimumSaved = ref(false)
const formError = ref<string | null>(null)
const working = ref(false)

watch(open, (value) => {
  if (!value || !props.item) return
  product.value = props.item
  tab.value = props.initialTab
  restock.value = { quantity: '', reason: '' }
  adjust.value = { stock: String(props.item.stock.current), reason: '' }
  minimum.value = String(props.item.stock.minimum)
  restockErrors.value = {}
  adjustErrors.value = {}
  minimumError.value = undefined
  minimumSaved.value = false
  formError.value = null
})

const current = computed(() => product.value?.stock.current ?? 0)

/** "Quedarás con N unidades" mientras se escribe (solo si la cantidad es válida). */
const restockPreview = computed(() => {
  const result = validateRestock(restock.value, current.value)
  return 'value' in result ? `Quedarás con ${unitsLabel(current.value + result.value.quantity)}.` : ''
})
const adjustPreview = computed(() => {
  const result = validateAdjust({ ...adjust.value, reason: 'xxx' }, current.value)
  if (!('value' in result)) return ''
  const difference = result.value.stock - current.value
  const sign = difference > 0 ? '+' : '−'
  return `Diferencia: ${sign}${unitsLabel(Math.abs(difference))}.`
})

const REASONS = ['Conteo', 'Merma', 'Vencido'] as const

const TABS: { id: StockTab; label: string }[] = [
  { id: 'reponer', label: 'Reponer' },
  { id: 'corregir', label: 'Corregir stock' },
  { id: 'historial', label: 'Historial' },
]
const tabId = (id: StockTab) => `${uid}-tab-${id}`
const panelId = (id: StockTab) => `${uid}-panel-${id}`

/** Flechas izquierda/derecha, Inicio y Fin entre pestañas (patrón ARIA de tabs). */
async function onTabKey(event: KeyboardEvent): Promise<void> {
  const index = TABS.findIndex((item) => item.id === tab.value)
  const last = TABS.length - 1
  const next =
    event.key === 'ArrowRight' ? (index + 1) % TABS.length
    : event.key === 'ArrowLeft' ? (index - 1 + TABS.length) % TABS.length
    : event.key === 'Home' ? 0
    : event.key === 'End' ? last
    : null
  if (next === null) return
  event.preventDefault()
  const target = TABS[next]
  if (!target) return
  tab.value = target.id
  await nextTick()
  document.getElementById(tabId(target.id))?.focus()
}

const messageOf = (cause: unknown): string =>
  cause instanceof ApiError && cause.status < 500 ? cause.detail : 'Tuvimos un problema. Intenta nuevamente.'

async function save(action: () => Promise<InventoryItem>, fields: readonly string[], onFieldError: (path: string, message: string) => void) {
  if (working.value) return
  working.value = true
  formError.value = null
  try {
    const updated = await action()
    await invalidateInventory(queryClient)
    open.value = false
    emit('done', `Stock de ${updated.name} actualizado: ${unitsLabel(updated.stock.current)}.`)
  } catch (cause) {
    const field = cause instanceof ApiError ? fields.find((path) => cause.fieldError(path)) : undefined
    if (field && cause instanceof ApiError) onFieldError(field, cause.fieldError(field) ?? '')
    else formError.value = messageOf(cause)
  } finally {
    working.value = false
  }
}

function submitRestock(): void {
  const item = product.value
  if (!item) return
  const result = validateRestock(restock.value, item.stock.current)
  restockErrors.value = 'errors' in result ? result.errors : {}
  if (!('value' in result)) return
  const { quantity, reason } = result.value
  void save(() => inventoryApi.restock(item.productId, quantity, reason), ['quantity', 'reason'], (path, message) => {
    restockErrors.value = { [path]: message }
  })
}

function submitAdjust(): void {
  const item = product.value
  if (!item) return
  const result = validateAdjust(adjust.value, item.stock.current)
  adjustErrors.value = 'errors' in result ? result.errors : {}
  if (!('value' in result)) return
  const { stock, reason } = result.value
  void save(() => inventoryApi.adjust(item.productId, stock, reason), ['stock', 'reason'], (path, message) => {
    adjustErrors.value = { [path]: message }
  })
}

async function saveMinimum(): Promise<void> {
  const item = product.value
  if (!item || working.value) return
  minimumSaved.value = false
  const result = parseMinimum(minimum.value)
  if ('error' in result) {
    minimumError.value = result.error
    return
  }
  minimumError.value = undefined
  working.value = true
  try {
    product.value = await inventoryApi.setMinimum(item.productId, result.value)
    minimum.value = String(product.value.stock.minimum)
    minimumSaved.value = true
    await invalidateInventory(queryClient)
  } catch (cause) {
    minimumError.value = cause instanceof ApiError ? (cause.fieldError('minimumStock') ?? messageOf(cause)) : messageOf(cause)
  } finally {
    working.value = false
  }
}
</script>

<template>
  <AppDialog v-model:open="open" :title="product?.name ?? ''" :description="product?.sku ? `SKU ${product.sku}` : undefined">
    <div v-if="product" class="flex flex-col gap-gutter-lg">
      <div class="flex flex-col gap-gutter-md rounded-lg bg-surface-container p-gutter-md">
        <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
          <p class="font-body text-body-md text-on-surface">
            Stock actual: <strong class="font-semibold tabular-nums">{{ unitsLabel(product.stock.current) }}</strong>
          </p>
          <StatusChip kind="stock" :status="CHIP_STATUS[product.stock.status]" :label="FILTER_LABELS[product.stock.status]" />
        </div>
        <form class="flex flex-col gap-gutter-sm sm:flex-row sm:items-start" novalidate @submit.prevent="saveMinimum">
          <InputField
            v-model="minimum"
            label="Stock mínimo"
            name="minimumStock"
            inputmode="numeric"
            autocomplete="off"
            :error="minimumError"
            class="flex-1"
            @input="minimumSaved = false"
          />
          <div class="sm:pt-6">
            <AppButton type="submit" variant="secondary" :disabled="working">Guardar mínimo</AppButton>
          </div>
        </form>
        <p class="font-body text-body-sm text-on-surface-variant" aria-live="polite">
          {{
            minimumSaved
              ? `Mínimo guardado: ${formatNumber(product.stock.minimum)}.`
              : 'Te avisamos cuando el stock llega al mínimo.'
          }}
        </p>
      </div>

      <div role="tablist" aria-label="Acciones de stock" class="flex gap-gutter-xs border-b border-outline-variant">
        <button
          v-for="entry in TABS"
          :id="tabId(entry.id)"
          :key="entry.id"
          type="button"
          role="tab"
          :aria-selected="tab === entry.id"
          :aria-controls="panelId(entry.id)"
          :tabindex="tab === entry.id ? 0 : -1"
          :class="[
            '-mb-px min-h-11 cursor-pointer border-b-2 px-gutter-md font-label text-label-md font-semibold transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-primary',
            tab === entry.id ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface',
          ]"
          @click="tab = entry.id"
          @keydown="onTabKey"
        >
          {{ entry.label }}
        </button>
      </div>

      <div
        v-show="tab === 'reponer'"
        :id="panelId('reponer')"
        role="tabpanel"
        :aria-labelledby="tabId('reponer')"
        tabindex="0"
        class="focus-visible:outline-2 focus-visible:outline-primary"
      >
        <form class="flex flex-col gap-gutter-md" novalidate @submit.prevent="submitRestock">
          <InputField
            v-model="restock.quantity"
            label="Unidades que llegaron"
            name="quantity"
            inputmode="numeric"
            autocomplete="off"
            required
            :error="restockErrors.quantity"
            :hint="restockPreview || undefined"
          />
          <InputField
            v-model="restock.reason"
            label="Motivo (opcional)"
            name="reason"
            maxlength="160"
            placeholder="Ej.: Compra al proveedor"
            :error="restockErrors.reason"
          />
          <AppButton type="submit" :disabled="working">{{ working ? 'Guardando…' : 'Reponer' }}</AppButton>
        </form>
      </div>

      <div
        v-show="tab === 'corregir'"
        :id="panelId('corregir')"
        role="tabpanel"
        :aria-labelledby="tabId('corregir')"
        tabindex="0"
        class="focus-visible:outline-2 focus-visible:outline-primary"
      >
        <form class="flex flex-col gap-gutter-md" novalidate @submit.prevent="submitAdjust">
          <InputField
            v-model="adjust.stock"
            label="Unidades que tienes realmente"
            name="stock"
            inputmode="numeric"
            autocomplete="off"
            required
            :error="adjustErrors.stock"
            :hint="adjustPreview || undefined"
          />
          <div class="flex flex-col gap-gutter-sm">
            <InputField
              v-model="adjust.reason"
              label="Motivo"
              name="adjustReason"
              maxlength="160"
              required
              placeholder="Ej.: Conteo"
              :error="adjustErrors.reason"
            />
            <div role="group" aria-label="Motivos frecuentes" class="flex flex-wrap gap-gutter-xs">
              <button
                v-for="reason in REASONS"
                :key="reason"
                type="button"
                :aria-pressed="adjust.reason === reason"
                :class="[
                  'min-h-11 cursor-pointer rounded-full px-gutter-md font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                  adjust.reason === reason ? 'bg-primary text-on-primary' : 'border border-outline bg-surface text-on-surface hover:bg-accent',
                ]"
                @click="adjust.reason = reason"
              >
                {{ reason }}
              </button>
            </div>
          </div>
          <AppButton type="submit" :disabled="working">{{ working ? 'Guardando…' : 'Guardar corrección' }}</AppButton>
        </form>
      </div>

      <div
        v-show="tab === 'historial'"
        :id="panelId('historial')"
        role="tabpanel"
        :aria-labelledby="tabId('historial')"
        tabindex="0"
        class="focus-visible:outline-2 focus-visible:outline-primary"
      >
        <MovementHistory :product-id="open && tab === 'historial' ? product.productId : null" />
      </div>

      <p v-if="formError" role="alert" class="font-body text-body-sm text-error">{{ formError }}</p>
    </div>
  </AppDialog>
</template>
