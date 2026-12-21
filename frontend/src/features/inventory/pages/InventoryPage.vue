<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Download,
  PackagePlus,
  Search,
  SearchX,
  TriangleAlert,
} from '@lucide/vue'
import { ApiError } from '@/app/http'
import { HeaderActions } from '@/shared/layouts'
import { saveFile } from '@/shared/lib/download'
import { formatNumber } from '@/shared/lib/format'
import { AppButton, EmptyState, ErrorState, KpiCard, SkeletonBlock } from '@/shared/ui'
import { INVENTORY_FILTERS, inventoryApi, type InventoryItem, type InventoryParams } from '../api/inventory.api'
import AlertSettingsDialog from '../components/AlertSettingsDialog.vue'
import InventoryList from '../components/InventoryList.vue'
import StockDialog, { type StockTab } from '../components/StockDialog.vue'
import {
  DEFAULT_PARAMS,
  FILTER_LABELS,
  alertFilter,
  alertMessage,
  filterCount,
  paramsFromQuery,
  queryFromParams,
} from '../lib/inventory'
import { useInventoryList } from '../queries'

/** Pantalla P5 "Inventario" (spec 2B-2). Filtro, búsqueda y página en la URL. */

const SEARCH_DELAY_MS = 300

const route = useRoute()
const router = useRouter()
const params = computed(() => paramsFromQuery(route.query))
const { data, isPending, isError, isFetching, refetch } = useInventoryList(params)

/** Cambia los parámetros en la URL. Al filtrar o buscar se vuelve a la página 1. */
function navigate(changes: Partial<InventoryParams>, replace = false): void {
  const next: InventoryParams = { ...params.value, ...changes }
  if (!('pagina' in changes)) next.pagina = 1
  const location = { name: 'inventario', query: queryFromParams(next) } as const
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
const banner = computed(() => (summary.value ? alertMessage(summary.value) : null))
const filtered = computed(() => params.value.estado !== 'todos' || params.value.buscar !== '')
const resultsLabel = computed(() => {
  const total = data.value?.pagination.total
  if (total === undefined) return ''
  return total === 1 ? '1 producto' : `${formatNumber(total)} productos`
})

function clearFilters(): void {
  searchText.value = ''
  void router.push({ name: 'inventario', query: queryFromParams(DEFAULT_PARAMS) })
}

// Diálogo del producto (decisión 1.a).
const selected = ref<InventoryItem | null>(null)
const selectedTab = ref<StockTab>('reponer')
const stockOpen = ref(false)
function openStock(item: InventoryItem, tab: StockTab): void {
  selected.value = item
  selectedTab.value = tab
  stockOpen.value = true
}

/**
 * Al cerrar el diálogo el navegador devuelve el foco al botón que lo abrió, pero si el cambio mueve
 * la fila (lo urgente va primero) el foco se pierde: se devuelve al lápiz del producto cuando la
 * lista termina de actualizarse (WCAG 2.4.3).
 */
const FOCUS_WINDOW_MS = 3000
const returnFocusTo = ref<string | null>(null)
let focusTimer: ReturnType<typeof setTimeout> | undefined
watch(stockOpen, (value) => {
  clearTimeout(focusTimer)
  returnFocusTo.value = value ? null : (selected.value?.productId ?? null)
  if (!value) focusTimer = setTimeout(() => (returnFocusTo.value = null), FOCUS_WINDOW_MS)
})
onBeforeUnmount(() => clearTimeout(focusTimer))
watch([isFetching, data, returnFocusTo], async () => {
  const productId = returnFocusTo.value
  if (isFetching.value || !productId) return
  await nextTick()
  const active = document.activeElement
  if (active && active !== document.body) return
  const buttons = document.querySelectorAll<HTMLElement>(`[data-stock-edit="${productId}"]`)
  Array.from(buttons).find((button) => button.offsetParent !== null)?.focus()
})

const alertsOpen = ref(false)

const notice = ref<string | null>(null)
const exportError = ref<string | null>(null)
const exporting = ref(false)

/** Descarga el CSV del filtro actual con el token de la sesión (spec 2B-2, alcance 7). */
async function exportCsv(): Promise<void> {
  if (exporting.value) return
  exporting.value = true
  exportError.value = null
  try {
    const { blob, filename } = await inventoryApi.exportCsv(params.value)
    const name = filename ?? 'inventario.csv'
    saveFile(blob, name)
    notice.value = `Descargaste ${name}.`
  } catch (cause) {
    exportError.value =
      cause instanceof ApiError && cause.status < 500 ? cause.detail : 'No pudimos exportar tu inventario. Intenta nuevamente.'
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <!--
    5A-2 (ajuste 4): desde 1280 px, dos columnas como Productos: a la izquierda el aviso y los contadores (3/12),
    a la derecha buscador, filtros, listado y acciones (9/12), sin scroll general. Abajo de 1280 px los contenedores
    de columna no generan caja (display: contents) y la página queda en una sola columna, en el mismo orden.
  -->
  <div class="flex flex-col gap-gutter-lg xl:grid xl:grid-cols-12 xl:items-start xl:gap-x-gutter-lg xl:gap-y-gutter-md">
    <HeaderActions>
      <div class="hidden items-center gap-gutter-xs md:flex">
        <AppButton variant="ghost" :icon="BellRing" @click="alertsOpen = true">Configurar alertas</AppButton>
        <AppButton variant="secondary" :icon="Download" :disabled="exporting" @click="exportCsv">
          {{ exporting ? 'Exportando…' : 'Exportar inventario' }}
        </AppButton>
      </div>
    </HeaderActions>

    <p class="sr-only" aria-live="polite">{{ notice ?? '' }}</p>
    <div
      v-if="notice"
      class="flex items-center justify-between gap-gutter-md rounded-md border border-secondary bg-surface p-gutter-md font-body text-body-md text-on-surface xl:col-span-12"
    >
      <span>{{ notice }}</span>
      <AppButton variant="ghost" @click="notice = null">Cerrar</AppButton>
    </div>
    <p v-if="exportError" role="alert" class="rounded-md border border-error bg-surface p-gutter-md font-body text-body-md text-error xl:col-span-12">
      {{ exportError }}
    </p>

    <div class="contents xl:col-span-3 xl:flex xl:flex-col xl:gap-gutter-md">
      <!-- Aviso de stock bajo (mockup P5) -->
      <section
        v-if="banner && summary"
        aria-label="Aviso de stock"
        class="flex flex-col gap-gutter-sm rounded-lg border border-error bg-surface p-gutter-md sm:flex-row sm:items-center sm:justify-between xl:flex-col xl:items-stretch"
      >
        <p class="flex items-start gap-gutter-sm font-body text-body-md text-on-surface">
          <TriangleAlert class="mt-0.5 size-5 shrink-0 text-error" aria-hidden="true" />
          {{ banner }}
        </p>
        <AppButton variant="secondary" class="shrink-0" @click="navigate({ estado: alertFilter(summary) })">Ver productos</AppButton>
      </section>

      <!-- Contadores de la tienda -->
      <section aria-label="Resumen del inventario" class="grid grid-cols-1 gap-gutter-md sm:grid-cols-3 xl:grid-cols-1">
        <template v-if="summary">
          <KpiCard
            label="Productos en stock"
            :value="summary.inStock"
            :icon="CircleCheck"
            hint="Con al menos 1 unidad"
            :to="{ name: 'inventario' }"
          />
          <KpiCard label="Stock bajo" :value="summary.lowStock" :icon="TriangleAlert" :to="{ name: 'inventario', query: { estado: 'stock_bajo' } }" />
          <KpiCard label="Agotados" :value="summary.outOfStock" :icon="CircleX" :to="{ name: 'inventario', query: { estado: 'agotado' } }" />
        </template>
        <template v-else-if="isPending">
          <SkeletonBlock v-for="index in 3" :key="index" shape="block" class="h-28 w-full" label="Cargando resumen…" />
        </template>
      </section>
    </div>

    <div class="contents xl:col-span-9 xl:flex xl:flex-col xl:gap-gutter-md">
      <section aria-label="Filtros del inventario" class="flex flex-col gap-gutter-md">
        <label for="buscar-inventario" class="relative flex items-center">
          <span class="sr-only">Buscar producto</span>
          <Search class="pointer-events-none absolute left-3 size-5 text-on-surface-variant" aria-hidden="true" />
          <input
            id="buscar-inventario"
            v-model="searchText"
            type="search"
            name="buscar"
            maxlength="100"
            placeholder="Buscar por nombre o SKU…"
            autocomplete="off"
            class="min-h-11 w-full rounded-md border border-outline bg-surface py-2.5 pr-gutter-md pl-11 font-body text-body-md text-on-surface placeholder:text-on-surface-variant transition-colors duration-state-change ease-state-change focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </label>
        <div role="group" aria-label="Estado de stock" class="flex flex-wrap gap-gutter-sm">
          <button
            v-for="value in INVENTORY_FILTERS"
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

      <section aria-label="Listado de inventario" class="flex flex-col gap-gutter-md" :aria-busy="isFetching">
        <p
          v-show="!isPending && !isError && (data?.items.length ?? 0) > 0"
          class="font-body text-body-sm text-on-surface-variant"
          aria-live="polite"
        >
          {{ isPending ? '' : resultsLabel }}
        </p>

        <SkeletonBlock v-if="isPending" :lines="6" label="Cargando inventario…" />
        <ErrorState v-else-if="isError" :retrying="isFetching" @retry="refetch()" />
        <template v-else-if="data">
          <EmptyState
            v-if="data.items.length === 0 && data.summary.total === 0"
            :icon="PackagePlus"
            title="Todavía no tienes productos"
            description="Agrega tu primer producto y aquí verás cuánto te queda de cada uno."
          >
            <template #action>
              <AppButton :icon="PackagePlus" :to="{ name: 'producto-nuevo' }">Agregar producto</AppButton>
            </template>
          </EmptyState>
          <EmptyState
            v-else-if="data.items.length === 0 && filtered"
            :icon="SearchX"
            title="No hay productos con este filtro"
            description="Prueba con otra búsqueda o mira todos tus productos."
          >
            <template #action>
              <AppButton variant="secondary" @click="clearFilters">Ver todos</AppButton>
            </template>
          </EmptyState>
          <EmptyState v-else-if="data.items.length === 0" title="Esta página no tiene productos">
            <template #action>
              <AppButton variant="secondary" @click="navigate({ pagina: 1 })">Ir a la primera página</AppButton>
            </template>
          </EmptyState>
          <template v-else>
            <InventoryList :items="data.items" @open="openStock" />
            <nav
              v-if="data.pagination.totalPages > 1"
              aria-label="Páginas del inventario"
              class="flex items-center justify-between gap-gutter-md pt-gutter-sm"
            >
              <AppButton
                variant="secondary"
                :icon="ChevronLeft"
                :disabled="data.pagination.page <= 1"
                @click="navigate({ pagina: data.pagination.page - 1 })"
              >
                Anterior
              </AppButton>
              <span class="font-body text-body-sm text-on-surface-variant tabular-nums" aria-current="page">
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

      <!-- Acciones del mockup en móvil (spec 2B-2, alcance 8); desde tablet van al header. -->
      <section aria-label="Acciones del inventario" class="grid grid-cols-1 gap-gutter-sm md:flex md:justify-start">
        <AppButton :icon="PackagePlus" :to="{ name: 'producto-nuevo' }">Agregar producto</AppButton>
        <AppButton variant="secondary" :icon="Download" :disabled="exporting" class="md:hidden" @click="exportCsv">
          {{ exporting ? 'Exportando…' : 'Exportar inventario' }}
        </AppButton>
        <AppButton variant="ghost" :icon="BellRing" class="md:hidden" @click="alertsOpen = true">Configurar alertas</AppButton>
      </section>
    </div>

    <StockDialog v-model:open="stockOpen" :item="selected" :initial-tab="selectedTab" @done="notice = $event" />
    <AlertSettingsDialog v-model:open="alertsOpen" :items="data?.items ?? []" />
  </div>
</template>
