<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { ArrowLeft, Plus, Save, Search, Trash2 } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { useProductList, type ProductListItem } from '@/features/catalog'
import { formatCLP, formatNumber } from '@/shared/lib/format'
import { AppButton, AppCard, ErrorState, InputField, SkeletonBlock } from '@/shared/ui'
import { ordersApi, type ManualChannel } from '../api/orders.api'
import { setOrderFlash } from '../lib/flash'
import {
  CHANNEL_LABELS,
  EMAIL_MAX,
  MAX_LINES,
  NAME_MAX,
  draftTotal,
  hasErrors,
  lineQuantity,
  validateDraft,
  type DraftErrors,
  type DraftOrder,
} from '../lib/orders'
import { invalidateOrders } from '../queries'

/**
 * "Nuevo pedido" (spec 3A-2, alcance 5; decisión 2): el emprendedor anota un pedido que le llegó por
 * WhatsApp o en la tienda. Los productos salen de la lista del catálogo, que trae precio y stock.
 */

const SEARCH_DELAY_MS = 300
const CHANNELS: ManualChannel[] = ['whatsapp', 'tienda_fisica']

const router = useRouter()
const queryClient = useQueryClient()

const draft = ref<DraftOrder>({ customerName: '', customerPhone: '', customerEmail: '', channel: '', lines: [] })
const errors = ref<DraftErrors>({})
const formError = ref<string | null>(null)
const saving = ref(false)
const submitted = ref(false)

// Buscador de productos, con espera mientras se escribe.
const searchText = ref('')
const search = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(searchText, (value) => {
  clearTimeout(timer)
  timer = setTimeout(() => (search.value = value.trim()), SEARCH_DELAY_MS)
})
onBeforeUnmount(() => clearTimeout(timer))
const products = useProductList(() => ({ pagina: 1, buscar: search.value, filtro: 'todos' as const, categoria: '' }))

const added = computed(() => new Set(draft.value.lines.map((line) => line.productId)))
const total = computed(() => draftTotal(draft.value.lines))
const stockLabel = (units: number): string => (units === 1 ? '1 disponible' : `${formatNumber(units)} disponibles`)

/** Nombre del botón de cada resultado: agregar, ya agregado o agotado. */
function addLabel(product: ProductListItem): string {
  if (added.value.has(product.id)) return `Agregado: ${product.name} ya está en el pedido`
  if (product.stock.current < 1) return `Agregar ${product.name} (agotado)`
  return `Agregar ${product.name}`
}

const lineQuantityId =(productId: string) => `cantidad-${productId}`

async function addProduct(product: ProductListItem): Promise<void> {
  if (product.stock.current < 1 || added.value.has(product.id) || draft.value.lines.length >= MAX_LINES) return
  draft.value.lines.push({
    productId: product.id,
    name: product.name,
    priceClp: product.priceClp,
    available: product.stock.current,
    quantity: '1',
  })
  if (submitted.value) errors.value = validateDraft(draft.value)
  else if (errors.value.lines) errors.value = { ...errors.value, lines: undefined }
  await nextTick()
  document.getElementById(lineQuantityId(product.id))?.focus()
}

function removeLine(productId: string): void {
  draft.value.lines = draft.value.lines.filter((line) => line.productId !== productId)
  if (submitted.value) errors.value = validateDraft(draft.value)
}

/** Después del primer intento, los errores se recalculan mientras se corrige. */
watch(
  draft,
  (value) => {
    if (submitted.value) errors.value = validateDraft(value)
  },
  { deep: true },
)

const formEl = useTemplateRef<HTMLFormElement>('formEl')
const alertEl = useTemplateRef<HTMLElement>('alertEl')
async function focusFirstError(): Promise<void> {
  await nextTick()
  const invalid = formEl.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  if (invalid) invalid.focus()
  else alertEl.value?.focus()
}

/** Errores de la API (422 y 409) en su campo o en su línea (`items.N.quantity`). */
function applyApiErrors(cause: ApiError): boolean {
  const next: DraftErrors = {}
  const byLine: Record<string, string> = {}
  for (const { path, message } of cause.errors) {
    const item = /^items\.(\d+)\./.exec(path)
    const line = item ? draft.value.lines[Number(item[1])] : undefined
    if (line) byLine[line.productId] = message
    else if (path === 'items') next.lines = message
    else if (path === 'customerName' || path === 'customerPhone' || path === 'customerEmail' || path === 'channel') next[path] = message
  }
  if (Object.keys(byLine).length > 0) next.byLine = byLine
  errors.value = next
  return hasErrors(next)
}

async function save(): Promise<void> {
  if (saving.value) return
  submitted.value = true
  formError.value = null
  errors.value = validateDraft(draft.value)
  if (hasErrors(errors.value) || !draft.value.channel) {
    formError.value = 'Revisa los datos marcados.'
    await focusFirstError()
    return
  }
  saving.value = true
  try {
    const order = await ordersApi.create({
      customerName: draft.value.customerName.trim(),
      customerPhone: draft.value.customerPhone.trim(),
      customerEmail: draft.value.customerEmail.trim(),
      channel: draft.value.channel,
      items: draft.value.lines.map((line) => ({ productId: line.productId, quantity: lineQuantity(line) ?? 0 })),
    })
    await invalidateOrders(queryClient)
    setOrderFlash(`Pedido ${order.orderCode} creado`)
    await router.push({ name: 'pedidos', query: { pedido: order.id } })
  } catch (cause) {
    if (cause instanceof ApiError && cause.status < 500) {
      applyApiErrors(cause)
      formError.value = cause.detail
    } else {
      formError.value = 'No pudimos guardar el pedido. Intenta nuevamente.'
    }
    await focusFirstError()
  } finally {
    saving.value = false
  }
}

const radioClasses =
  'flex min-h-11 flex-1 cursor-pointer items-center gap-gutter-sm rounded-md border border-outline bg-surface px-gutter-md font-label text-label-lg text-on-surface transition-colors duration-state-change ease-state-change has-checked:border-primary has-checked:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary'
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-col gap-gutter-lg">
    <AppButton variant="ghost" :icon="ArrowLeft" :to="{ name: 'pedidos' }" class="self-start">Volver a pedidos</AppButton>

    <form ref="formEl" novalidate aria-label="Nuevo pedido" class="flex flex-col gap-gutter-lg" @submit.prevent="save">
      <div
        v-if="formError"
        ref="alertEl"
        role="alert"
        tabindex="-1"
        class="rounded-md border border-error bg-surface p-gutter-md font-body text-body-sm text-error focus-visible:outline-2 focus-visible:outline-error"
      >
        {{ formError }}
      </div>

      <AppCard as="section" aria-labelledby="cliente-pedido" class="flex flex-col gap-gutter-lg">
        <h2 id="cliente-pedido" class="font-headline text-title-md text-on-surface">Cliente</h2>
        <InputField
          v-model="draft.customerName"
          label="Nombre"
          name="customerName"
          :maxlength="NAME_MAX"
          placeholder="Ej: Juan Pérez"
          autocomplete="off"
          required
          :error="errors.customerName"
        />
        <div class="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2">
          <InputField
            v-model="draft.customerPhone"
            label="Celular"
            type="tel"
            name="customerPhone"
            prefix="+56"
            inputmode="tel"
            maxlength="20"
            placeholder="9 8765 4321"
            autocomplete="off"
            hint="Opcional. Para escribirle por WhatsApp."
            :error="errors.customerPhone"
          />
          <InputField
            v-model="draft.customerEmail"
            label="Correo"
            type="email"
            name="customerEmail"
            :maxlength="EMAIL_MAX"
            autocomplete="off"
            hint="Opcional."
            :error="errors.customerEmail"
          />
        </div>
        <fieldset class="flex flex-col gap-gutter-sm" :aria-describedby="errors.channel ? 'canal-error' : undefined">
          <legend class="mb-gutter-xs font-label text-label-lg text-on-surface">
            ¿Por dónde llegó? <span class="text-error" aria-hidden="true">*</span>
          </legend>
          <div class="flex flex-col gap-gutter-sm sm:flex-row">
            <label v-for="channel in CHANNELS" :key="channel" :class="radioClasses">
              <input
                v-model="draft.channel"
                type="radio"
                name="channel"
                :value="channel"
                :aria-invalid="errors.channel ? 'true' : undefined"
                class="size-5 shrink-0 cursor-pointer accent-primary focus-visible:outline-none"
              />
              {{ CHANNEL_LABELS[channel] }}
            </label>
          </div>
          <p v-if="errors.channel" id="canal-error" class="font-body text-body-sm text-error">{{ errors.channel }}</p>
        </fieldset>
      </AppCard>

      <AppCard as="section" aria-labelledby="productos-pedido" class="flex flex-col gap-gutter-lg">
        <h2 id="productos-pedido" class="font-headline text-title-md text-on-surface">Productos</h2>

        <div class="flex flex-col gap-gutter-sm">
          <label for="buscar-producto" class="relative flex items-center">
            <span class="sr-only">Buscar producto para agregar</span>
            <Search class="pointer-events-none absolute left-3 size-5 text-on-surface-variant" aria-hidden="true" />
            <input
              id="buscar-producto"
              v-model="searchText"
              type="search"
              maxlength="100"
              placeholder="Buscar producto por nombre o SKU…"
              autocomplete="off"
              class="min-h-11 w-full rounded-md border border-outline bg-surface py-2.5 pr-gutter-md pl-11 font-body text-body-md text-on-surface placeholder:text-on-surface-variant transition-colors duration-state-change ease-state-change focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </label>
          <SkeletonBlock v-if="products.isPending.value" :lines="3" label="Cargando productos…" />
          <ErrorState v-else-if="products.isError.value" :retrying="products.isFetching.value" @retry="products.refetch()" />
          <p
            v-else-if="(products.data.value?.items.length ?? 0) === 0"
            class="font-body text-body-md text-on-surface-variant"
          >
            {{ search ? 'No encontramos productos con esa búsqueda.' : 'Todavía no tienes productos en tu catálogo.' }}
          </p>
          <ul
            v-else
            aria-label="Productos para agregar"
            class="flex max-h-80 flex-col divide-y divide-outline-variant overflow-y-auto rounded-md border border-outline-variant"
          >
            <li
              v-for="product in products.data.value?.items"
              :key="product.id"
              class="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-xs"
            >
              <span class="flex min-w-0 flex-col font-body text-body-md">
                <span class="break-words text-on-surface">{{ product.name }}</span>
                <span class="text-body-sm text-on-surface-variant">
                  {{ formatCLP(product.priceClp) }} ·
                  <span :class="product.stock.current < 1 ? 'text-error' : ''">
                    {{ product.stock.current < 1 ? 'Agotado' : stockLabel(product.stock.current) }}
                  </span>
                </span>
              </span>
              <AppButton
                variant="secondary"
                :icon="Plus"
                :disabled="product.stock.current < 1 || added.has(product.id) || draft.lines.length >= MAX_LINES"
                :aria-label="addLabel(product)"
                class="shrink-0"
                @click="addProduct(product)"
              >
                {{ added.has(product.id) ? 'Agregado' : 'Agregar' }}
              </AppButton>
            </li>
          </ul>
        </div>

        <section aria-labelledby="lineas-pedido" class="flex flex-col gap-gutter-sm">
          <h3 id="lineas-pedido" class="font-label text-label-lg text-on-surface">
            En el pedido <span class="text-error" aria-hidden="true">*</span>
          </h3>
          <p
            v-if="draft.lines.length === 0"
            :class="['font-body text-body-md', errors.lines ? 'text-error' : 'text-on-surface-variant']"
          >
            {{ errors.lines ?? 'Agrega productos desde el buscador.' }}
          </p>
          <ul v-else class="flex flex-col divide-y divide-outline-variant" data-order-lines>
            <li
              v-for="line in draft.lines"
              :key="line.productId"
              class="grid grid-cols-[1fr_auto_auto] items-start gap-gutter-sm py-gutter-sm sm:grid-cols-[1fr_9rem_7rem_auto]"
            >
              <span class="col-span-3 flex min-w-0 flex-col font-body text-body-md sm:col-span-1 sm:pt-2.5">
                <span class="break-words text-on-surface">{{ line.name }}</span>
                <span class="text-body-sm text-on-surface-variant">{{ formatCLP(line.priceClp) }} c/u · {{ stockLabel(line.available) }}</span>
              </span>
              <InputField
                :id="lineQuantityId(line.productId)"
                v-model="line.quantity"
                :label="`Cantidad de ${line.name}`"
                class="[&_label]:sr-only"
                inputmode="numeric"
                maxlength="9"
                autocomplete="off"
                :error="errors.byLine?.[line.productId]"
              />
              <span class="self-start pt-2.5 text-right font-mono text-body-md text-on-surface tabular-nums">
                {{ formatCLP((lineQuantity(line) ?? 0) * line.priceClp) }}
              </span>
              <button
                type="button"
                :aria-label="`Quitar ${line.name}`"
                class="inline-flex size-11 cursor-pointer items-center justify-center self-start rounded-md text-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-surface-container hover:text-error focus-visible:outline-2 focus-visible:outline-primary"
                @click="removeLine(line.productId)"
              >
                <Trash2 class="size-5" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <p class="flex items-center justify-between gap-gutter-md border-t border-outline-variant pt-gutter-sm font-label text-title-md text-on-surface">
            <span>Total</span>
            <span class="font-mono tabular-nums" aria-live="polite">{{ formatCLP(total) }}</span>
          </p>
        </section>
      </AppCard>

      <div class="flex flex-col-reverse gap-gutter-sm sm:flex-row sm:justify-end">
        <AppButton variant="ghost" :to="{ name: 'pedidos' }">Cancelar</AppButton>
        <AppButton type="submit" :icon="Save" :loading="saving">Guardar pedido</AppButton>
      </div>
    </form>
  </div>
</template>
