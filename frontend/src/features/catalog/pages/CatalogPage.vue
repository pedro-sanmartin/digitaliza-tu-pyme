<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight, PackagePlus, Search, SearchX, SlidersHorizontal, Warehouse } from '@lucide/vue'
import { HeaderActions } from '@/shared/layouts'
import { formatNumber } from '@/shared/lib/format'
import { AppButton, EmptyState, ErrorState } from '@/shared/ui'
import type { ListParams, ProductListItem } from '../api/catalog.api'
import DeleteProductDialog from '../components/DeleteProductDialog.vue'
import PlanUsage from '../components/PlanUsage.vue'
import ProductCard from '../components/ProductCard.vue'
import ProductFilters from '../components/ProductFilters.vue'
import ProductGridSkeleton from '../components/ProductGridSkeleton.vue'
import UpgradeDialog from '../components/UpgradeDialog.vue'
import { takeFlash } from '../composables/useFlash'
import { DEFAULT_PARAMS, hasActiveFilters, paramsFromQuery, queryFromParams } from '../lib/list-params'
import { useCategories, useProductList } from '../queries'

/** Pantalla P4 "Mis productos" (spec 2A-2, alcance 1–3, 7–9). Filtros, búsqueda y página en la URL. */

const SEARCH_DELAY_MS = 300

const route = useRoute()
const router = useRouter()
const params = computed(() => paramsFromQuery(route.query))
const { data, isPending, isError, isFetching, refetch } = useProductList(params)
const { data: categories } = useCategories()

/** Cambia los parámetros en la URL. Al filtrar o buscar se vuelve a la página 1. */
function navigate(changes: Partial<ListParams>, replace = false): void {
  const next: ListParams = { ...params.value, ...changes }
  if (!('pagina' in changes)) next.pagina = 1
  const location = { name: 'productos', query: queryFromParams(next) } as const
  void (replace ? router.replace(location) : router.push(location))
}

// Búsqueda mientras se escribe, con espera (decisión 5); la URL manda si cambia por "Atrás".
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

const filter = computed({
  get: () => params.value.filtro,
  set: (filtro) => navigate({ filtro }),
})
const category = computed({
  get: () => params.value.categoria,
  set: (categoria) => navigate({ categoria }),
})
const filtersOpen = ref(params.value.filtro !== 'todos' || params.value.categoria !== '')

function clearFilters(): void {
  searchText.value = ''
  void router.push({ name: 'productos', query: queryFromParams(DEFAULT_PARAMS) })
}

const usage = computed(() => data.value?.usage)
const atLimit = computed(() => usage.value !== undefined && usage.value.limit !== null && usage.value.used >= usage.value.limit)
const filtered = computed(() => hasActiveFilters(params.value))
const pagination = computed(() => data.value?.pagination)
const resultsLabel = computed(() => {
  const total = pagination.value?.total
  if (total === undefined) return ''
  return total === 1 ? '1 producto' : `${formatNumber(total)} productos`
})

const upgradeOpen = ref(false)
const deleting = ref<ProductListItem | null>(null)
const deleteOpen = ref(false)
function askDelete(product: ProductListItem): void {
  deleting.value = product
  deleteOpen.value = true
}

const notice = ref<string | null>(takeFlash())
function showNotice(message: string): void {
  notice.value = message
}
</script>

<template>
  <div class="flex flex-col gap-gutter-lg lg:gap-gutter-md">
    <HeaderActions>
      <div class="hidden md:block">
        <AppButton
          :icon="PackagePlus"
          :to="atLimit ? undefined : { name: 'producto-nuevo' }"
          :disabled="atLimit"
          :aria-describedby="atLimit ? 'plan-limit-reached' : undefined"
        >
          Agregar producto
        </AppButton>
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

    <!--
      5A-2 (ajuste 3): en escritorio, el uso del plan va sobre los filtros (columna izquierda) y el buscador sobre
      las tarjetas (columna derecha), así no ocupan filas propias. El orden del DOM (y del teclado) se mantiene.
    -->
    <div class="grid grid-cols-1 items-start gap-gutter-lg lg:gap-gutter-md xl:grid-cols-12 xl:gap-x-gutter-lg">
      <PlanUsage v-if="usage" class="xl:col-span-3 xl:col-start-1 xl:row-start-1" :usage="usage" @upgrade="upgradeOpen = true" />

      <section aria-label="Buscador del catálogo" class="flex items-center gap-gutter-sm xl:col-span-9 xl:col-start-4 xl:row-start-1">
        <label for="buscar-producto" class="relative flex flex-1 items-center">
          <span class="sr-only">Buscar producto</span>
          <Search class="pointer-events-none absolute left-3 size-5 text-on-surface-variant" aria-hidden="true" />
          <input
            id="buscar-producto"
            v-model="searchText"
            type="search"
            name="buscar"
            maxlength="100"
            placeholder="Buscar producto…"
            autocomplete="off"
            class="min-h-11 w-full rounded-md border border-outline bg-surface py-2.5 pr-gutter-md pl-11 font-body text-body-md text-on-surface placeholder:text-on-surface-variant transition-colors duration-state-change ease-state-change focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </label>
        <button
          type="button"
          :aria-expanded="filtersOpen"
          aria-controls="filtros-catalogo"
          class="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-gutter-xs rounded-md border border-primary bg-surface px-gutter-md py-2.5 font-label text-label-md text-primary transition-colors duration-state-change ease-state-change hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary md:hidden"
          @click="filtersOpen = !filtersOpen"
        >
          <SlidersHorizontal class="size-5" aria-hidden="true" />
          Filtrar
        </button>
      </section>

      <ProductFilters
        v-model:filter="filter"
        v-model:category="category"
        :categories="categories ?? []"
        :expanded="filtersOpen"
        class="xl:col-span-3 xl:col-start-1 xl:row-start-2"
      />

      <section
        aria-label="Listado de productos"
        class="flex flex-col gap-gutter-md xl:col-span-9 xl:col-start-4 xl:row-start-2"
        :aria-busy="isFetching"
      >
        <!-- Cantidad de resultados: visible y anunciada al cambiar (spec 2A-2, accesibilidad). -->
        <p v-show="!isPending && !isError && (data?.items.length ?? 0) > 0" class="font-body text-body-sm text-on-surface-variant" aria-live="polite">
          {{ isPending ? '' : resultsLabel }}
        </p>

        <ProductGridSkeleton v-if="isPending" />
        <ErrorState v-else-if="isError" :retrying="isFetching" @retry="refetch()" />
        <template v-else-if="data">
          <EmptyState
            v-if="data.items.length === 0 && filtered"
            :icon="SearchX"
            title="No encontramos productos"
            description="Prueba con otra búsqueda o quita los filtros."
          >
            <template #action>
              <AppButton variant="secondary" @click="clearFilters">Limpiar filtros</AppButton>
            </template>
          </EmptyState>
          <EmptyState
            v-else-if="data.items.length === 0 && data.pagination.total === 0"
            :icon="PackagePlus"
            title="Todavía no tienes productos"
            description="Agrega tu primer producto para que tus clientes lo vean en tu vitrina."
          >
            <template #action>
              <AppButton :icon="PackagePlus" :to="{ name: 'producto-nuevo' }">Agregar producto</AppButton>
            </template>
          </EmptyState>
          <EmptyState v-else-if="data.items.length === 0" title="Esta página no tiene productos">
            <template #action>
              <AppButton variant="secondary" @click="navigate({ pagina: 1 })">Ir a la primera página</AppButton>
            </template>
          </EmptyState>
          <template v-else>
            <div class="grid grid-cols-2 items-stretch gap-gutter-md md:grid-cols-3 md:gap-gutter-lg">
              <ProductCard v-for="product in data.items" :key="product.id" :product="product" @delete="askDelete" />
            </div>
            <nav
              v-if="data.pagination.totalPages > 1"
              aria-label="Páginas de productos"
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
    </div>

    <!-- Inventario en móvil: la barra inferior no lo tiene (decisión 2.a de 0D-1); también se llega por la campana. -->
    <div class="md:hidden">
      <AppButton variant="ghost" :icon="Warehouse" :to="{ name: 'inventario' }">Ver inventario</AppButton>
    </div>

    <!-- "Agregar producto" fijo sobre la barra inferior en móvil (spec 2A-2, alcance 9). -->
    <div class="fixed right-page-margin bottom-[calc(--spacing(20)+env(safe-area-inset-bottom))] z-20 md:hidden">
      <AppButton
        class="shadow-lg"
        :icon="PackagePlus"
        :to="atLimit ? undefined : { name: 'producto-nuevo' }"
        :disabled="atLimit"
        :aria-describedby="atLimit ? 'plan-limit-reached' : undefined"
      >
        Agregar producto
      </AppButton>
    </div>

    <UpgradeDialog v-model:open="upgradeOpen" />
    <DeleteProductDialog v-model:open="deleteOpen" :product="deleting" @done="showNotice" />
  </div>
</template>
