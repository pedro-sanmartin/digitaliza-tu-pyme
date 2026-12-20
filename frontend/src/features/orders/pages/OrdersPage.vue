<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import { ChevronLeft, ChevronRight, CircleCheck, ClipboardList, Inbox, Plus, Search, SearchX, Truck } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { HeaderActions } from '@/shared/layouts'
import { formatNumber } from '@/shared/lib/format'
import { AppButton, EmptyState, ErrorState, KpiCard, SkeletonBlock } from '@/shared/ui'
import { ORDER_FILTERS, ordersApi, type OrderLinePreview, type OrderParams, type TargetStatus } from '../api/orders.api'
import ConfirmStatusDialog, { type ActionError, type ConfirmTarget } from '../components/ConfirmStatusDialog.vue'
import OrderDialog from '../components/OrderDialog.vue'
import OrderList from '../components/OrderList.vue'
import { takeOrderFlash } from '../lib/flash'
import {
  DEFAULT_PARAMS,
  FILTER_LABELS,
  doneMessage,
  filterCount,
  needsConfirmation,
  openOrderFromQuery,
  paramsFromQuery,
  queryFromParams,
} from '../lib/orders'
import { invalidateOrders, useOrderList } from '../queries'

/** Pantalla P6 "Pedidos" (spec 3A-2). Filtro, búsqueda, página y pedido abierto en la URL. */

const SEARCH_DELAY_MS = 300

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const params = computed(() => paramsFromQuery(route.query))
const openId = computed(() => openOrderFromQuery(route.query))
const { data, isPending, isError, isFetching, refetch } = useOrderList(params)

/** Cambia los parámetros en la URL. Al filtrar o buscar se vuelve a la página 1 y se cierra el detalle. */
function navigate(changes: Partial<OrderParams>, replace = false): void {
  const next: OrderParams = { ...params.value, ...changes }
  if (!('pagina' in changes)) next.pagina = 1
  const location = { name: 'pedidos', query: queryFromParams(next) } as const
  void (replace ? router.replace(location) : router.push(location))
}

// Búsqueda mientras se escribe, con espera; la URL manda si cambia por "Atrás".
const searchText = ref(params.value.buscar)
let timer: ReturnType<typeof setTimeout> | undefined
watch(searchText, (value) => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (value.trim() !== params.value.buscar) navigate({ buscar: value.trim() }, true)
  }, SEARCH_DELAY_MS)
})
watch(
  () => params.value.buscar,
  (value) => {
    if (value !== searchText.value.trim()) searchText.value = value
  },
)
onBeforeUnmount(() => clearTimeout(timer))

const summary = computed(() => data.value?.summary)
const filtered = computed(() => params.value.estado !== 'todos' || params.value.buscar !== '')
const resultsLabel = computed(() => {
  const total = data.value?.pagination.total
  if (total === undefined) return ''
  return total === 1 ? '1 pedido' : `${formatNumber(total)} pedidos`
})

function clearFilters(): void {
  searchText.value = ''
  void router.push({ name: 'pedidos', query: queryFromParams(DEFAULT_PARAMS) })
}

// Detalle en un diálogo, abierto con `?pedido=` (alcance 4).
function openOrder(id: string): void {
  void router.replace({ name: 'pedidos', query: queryFromParams(params.value, id) })
}
const detailOpen = computed({
  get: () => openId.value !== null,
  set: (value) => {
    if (!value && openId.value) void router.replace({ name: 'pedidos', query: queryFromParams(params.value) })
  },
})

// Cambios de estado (decisión 1).
interface Pending extends ConfirmTarget {
  id: string
}
const notice = ref<string | null>(takeOrderFlash())
const busyId = ref<string | null>(null)
const actionError = ref<ActionError | null>(null)
const confirmOpen = ref(false)
const pending = ref<Pending | null>(null)

/**
 * Si el botón que tenía el foco desaparece (p. ej. "Cancelar pedido" o "Marcar entregado" tras
 * usarlos), el navegador lo deja en `body`. Se lleva al aviso del detalle, si está abierto, o al
 * botón "Detalle" del pedido (WCAG 2.4.3). Espera a que los diálogos terminen de cerrarse.
 */
async function keepFocus(orderId: string): Promise<void> {
  await nextTick()
  await new Promise((done) => setTimeout(done))
  const active = document.activeElement
  if (active && active !== document.body) return
  const target = detailOpen.value
    ? document.querySelector<HTMLElement>('[data-order-notice]')
    : Array.from(document.querySelectorAll<HTMLElement>(`[data-order-open="${orderId}"]`)).find((button) => button.offsetParent !== null)
  target?.focus()
}

// Al abrir otro pedido (o cerrar el detalle) el error y el aviso anteriores ya no corresponden.
watch(openId, (_value, previous) => {
  actionError.value = null
  notice.value = null
  if (previous) void keepFocus(previous)
})
watch(confirmOpen, (value) => {
  if (!value) actionError.value = null
})

function errorOf(cause: unknown): ActionError {
  if (cause instanceof ApiError && cause.status < 500) {
    return { message: cause.detail, items: cause.errors.filter((item) => item.path === 'status').map((item) => item.message) }
  }
  return { message: 'No pudimos cambiar el pedido. Intenta nuevamente.', items: [] }
}

async function change(order: { id: string; orderCode: string }, target: TargetStatus, reason: string | null = null): Promise<void> {
  if (busyId.value) return
  busyId.value = order.id
  actionError.value = null
  notice.value = null
  try {
    await ordersApi.changeStatus(order.id, target, reason)
    await invalidateOrders(queryClient)
    confirmOpen.value = false
    notice.value = doneMessage(order.orderCode, target)
    void keepFocus(order.id)
  } catch (cause) {
    actionError.value = errorOf(cause)
  } finally {
    busyId.value = null
  }
}

function onAction(order: { id: string; orderCode: string; lines: OrderLinePreview[] }, target: TargetStatus): void {
  if (needsConfirmation(target)) {
    pending.value = { id: order.id, orderCode: order.orderCode, lines: order.lines, target }
    actionError.value = null
    confirmOpen.value = true
    return
  }
  void change(order, target)
}

function onConfirm(reason: string | null): void {
  const target = pending.value
  if (target) void change(target, target.target, reason)
}

/** El error se muestra donde la persona está mirando: la confirmación, el detalle o la página. */
const errorPlace = computed(() => (!actionError.value ? null : confirmOpen.value ? 'confirm' : detailOpen.value ? 'detail' : 'page'))
</script>

<template>
  <div class="flex flex-col gap-gutter-lg">
    <HeaderActions>
      <div class="hidden md:flex">
        <AppButton :icon="Plus" :to="{ name: 'pedido-nuevo' }">Nuevo pedido</AppButton>
      </div>
    </HeaderActions>

    <p class="sr-only" aria-live="polite">{{ notice ?? '' }}</p>
    <div
      v-if="notice"
      class="flex items-center justify-between gap-gutter-md rounded-md border border-secondary bg-surface p-gutter-md font-body text-body-md text-on-surface"
    >
      <span>{{ notice }}</span>
      <AppButton variant="ghost" @click="notice = null">Cerrar</AppButton>
    </div>
    <div
      v-if="errorPlace === 'page' && actionError"
      role="alert"
      class="rounded-md border border-error bg-surface p-gutter-md font-body text-body-md text-error"
    >
      <p>{{ actionError.message }}</p>
      <ul v-if="actionError.items.length > 0" class="mt-gutter-xs list-disc pl-gutter-lg">
        <li v-for="item in actionError.items" :key="item">{{ item }}</li>
      </ul>
    </div>

    <!-- Contadores de la tienda (decisión 5 de 3A-1) -->
    <section aria-label="Resumen de pedidos" class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
      <template v-if="summary">
        <KpiCard label="Nuevos" :value="summary.nuevo" :icon="Inbox" :to="{ name: 'pedidos', query: { estado: 'nuevo' } }" />
        <KpiCard
          label="En preparación"
          :value="summary.en_preparacion"
          :icon="ClipboardList"
          :to="{ name: 'pedidos', query: { estado: 'en_preparacion' } }"
        />
        <KpiCard label="Despachados" :value="summary.despachado" :icon="Truck" :to="{ name: 'pedidos', query: { estado: 'despachado' } }" />
        <KpiCard
          label="Entregados hoy"
          :value="summary.deliveredToday"
          :icon="CircleCheck"
          :to="{ name: 'pedidos', query: { estado: 'entregado' } }"
        />
      </template>
      <template v-else-if="isPending">
        <SkeletonBlock v-for="index in 4" :key="index" shape="block" class="h-28 w-full" label="Cargando resumen…" />
      </template>
    </section>

    <section aria-label="Filtros de pedidos" class="flex flex-col gap-gutter-md">
      <label for="buscar-pedido" class="relative flex items-center">
        <span class="sr-only">Buscar pedido</span>
        <Search class="pointer-events-none absolute left-3 size-5 text-on-surface-variant" aria-hidden="true" />
        <input
          id="buscar-pedido"
          v-model="searchText"
          type="search"
          name="buscar"
          maxlength="100"
          placeholder="Buscar por código o cliente…"
          autocomplete="off"
          class="min-h-11 w-full rounded-md border border-outline bg-surface py-2.5 pr-gutter-md pl-11 font-body text-body-md text-on-surface placeholder:text-on-surface-variant transition-colors duration-state-change ease-state-change focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
        />
      </label>
      <div role="group" aria-label="Estado del pedido" class="flex flex-wrap gap-gutter-sm">
        <button
          v-for="value in ORDER_FILTERS"
          :key="value"
          type="button"
          :aria-pressed="params.estado === value"
          :class="[
            'min-h-11 shrink-0 cursor-pointer rounded-full px-gutter-md py-1.5 font-label text-label-md font-semibold whitespace-nowrap',
            'transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
            params.estado === value ? 'bg-primary text-on-primary' : 'border border-outline bg-surface text-on-surface hover:bg-accent',
          ]"
          @click="navigate({ estado: value })"
        >
          {{ FILTER_LABELS[value] }}<template v-if="summary"> ({{ formatNumber(filterCount(value, summary)) }})</template>
        </button>
      </div>
    </section>

    <section aria-label="Listado de pedidos" class="flex flex-col gap-gutter-md" :aria-busy="isFetching">
      <p
        v-show="!isPending && !isError && (data?.items.length ?? 0) > 0"
        class="font-body text-body-sm text-on-surface-variant"
        aria-live="polite"
      >
        {{ isPending ? '' : resultsLabel }}
      </p>

      <SkeletonBlock v-if="isPending" :lines="6" label="Cargando pedidos…" />
      <ErrorState v-else-if="isError" :retrying="isFetching" @retry="refetch()" />
      <template v-else-if="data">
        <EmptyState
          v-if="data.items.length === 0 && data.summary.total === 0"
          :icon="Inbox"
          title="Todavía no tienes pedidos"
          description="Cuando un cliente te compre aparecerá aquí. También puedes anotar los que te llegan por WhatsApp."
        >
          <template #action>
            <AppButton :icon="Plus" :to="{ name: 'pedido-nuevo' }">Nuevo pedido</AppButton>
          </template>
        </EmptyState>
        <EmptyState
          v-else-if="data.items.length === 0 && filtered"
          :icon="SearchX"
          title="No hay pedidos con este filtro"
          description="Prueba con otra búsqueda o mira todos tus pedidos."
        >
          <template #action>
            <AppButton variant="secondary" @click="clearFilters">Ver todos</AppButton>
          </template>
        </EmptyState>
        <EmptyState v-else-if="data.items.length === 0" title="Esta página no tiene pedidos">
          <template #action>
            <AppButton variant="secondary" @click="navigate({ pagina: 1 })">Ir a la primera página</AppButton>
          </template>
        </EmptyState>
        <template v-else>
          <OrderList :items="data.items" :busy-id="busyId" @action="onAction" @open="openOrder($event.id)" />
          <nav
            v-if="data.pagination.totalPages > 1"
            aria-label="Páginas de pedidos"
            class="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm sm:gap-gutter-md"
          >
            <AppButton
              variant="secondary"
              :icon="ChevronLeft"
              :disabled="data.pagination.page <= 1"
              @click="navigate({ pagina: data.pagination.page - 1 })"
            >
              Anterior
            </AppButton>
            <span
              class="order-first w-full text-center font-body text-body-sm text-on-surface-variant tabular-nums sm:order-none sm:w-auto"
              aria-current="page"
            >
              Página {{ data.pagination.page }} de {{ data.pagination.totalPages }}
            </span>
            <AppButton
              variant="secondary"
              :icon="ChevronRight"
              icon-position="right"
              :disabled="data.pagination.page >= data.pagination.totalPages"
              @click="navigate({ pagina: data.pagination.page + 1 })"
            >
              Siguiente
            </AppButton>
          </nav>
        </template>
      </template>
    </section>

    <!-- En móvil, "Nuevo pedido" al final de la lista como en el mockup (alcance 6). -->
    <section aria-label="Acciones de pedidos" class="grid grid-cols-1 md:hidden">
      <AppButton :icon="Plus" :to="{ name: 'pedido-nuevo' }">Nuevo pedido</AppButton>
    </section>

    <OrderDialog
      v-model:open="detailOpen"
      :order-id="openId"
      :busy="busyId !== null"
      :error="errorPlace === 'detail' ? actionError : null"
      :notice="notice"
      @action="onAction"
    />
    <ConfirmStatusDialog
      v-model:open="confirmOpen"
      :pending="pending"
      :busy="busyId !== null"
      :error="errorPlace === 'confirm' ? actionError : null"
      @confirm="onConfirm"
    />
  </div>
</template>
