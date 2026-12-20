<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { PackageSearch, Store } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { documentTitle } from '@/app/router/effects'
import { SkipLink } from '@/shared/layouts'
import { AppButton, EmptyState, ErrorState, SkeletonBlock } from '@/shared/ui'
import { storefrontApi } from '../api/storefront.api'
import CartBar from '../components/CartBar.vue'
import CheckoutDialog from '../components/CheckoutDialog.vue'
import StorefrontHeader from '../components/StorefrontHeader.vue'
import StorefrontProductCard from '../components/StorefrontProductCard.vue'
import {
  addOne,
  browserStorage,
  cartLines,
  cartUnits,
  linesTotal,
  loadCart,
  quantityOf,
  reconcile,
  removedNotice,
  removeItem,
  removeOne,
  saveCart,
  type CartItem,
} from '../lib/cart'
import { quantityAnnouncement } from '../lib/storefront'

/**
 * Vitrina pública `/t/:slug` (spec 3B-2, D-09): sin sesión y sin los layouts de la app. Una sola página
 * (decisión 1) con la cabecera de la tienda, filtros, productos, la barra "Ver pedido" y el diálogo del
 * pedido. El carrito se guarda en el navegador por tienda (decisión 2).
 */
const props = defineProps<{ slug: string }>()

const storage = browserStorage()
const query = useQuery({
  queryKey: computed(() => ['storefront', props.slug] as const),
  queryFn: () => storefrontApi.get(props.slug),
  // Una tienda que no existe no se reintenta; un error de red, una vez.
  retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 1,
})

const data = computed(() => query.data.value)
const notFound = computed(() => query.error.value instanceof ApiError && query.error.value.status === 404)
const failed = computed(() => query.isError.value && !notFound.value && !data.value)

const cart = ref<CartItem[]>([])
const restoredFor = ref<string | null>(null)
const notice = ref<string | null>(null)
const announcement = ref('')
const category = ref<number | null>(null)
const dialogOpen = ref(false)

// Cada vez que llega la vitrina (primera carga o al volver a la pestaña), el pedido se cruza con ella.
watch(
  data,
  (value) => {
    if (!value) return
    const base = restoredFor.value === props.slug ? cart.value : loadCart(props.slug, storage, Date.now())
    restoredFor.value = props.slug
    const result = reconcile(base, value.products)
    cart.value = result.cart
    const message = removedNotice(result.removed, result.vanished)
    if (message) notice.value = message
  },
  { immediate: true },
)

watch(cart, (value) => saveCart(props.slug, value, storage, Date.now()), { deep: true })

watch(
  [data, notFound],
  ([value, missing]) => {
    if (value) document.title = documentTitle(value.store.name)
    else if (missing) document.title = documentTitle('Tienda no encontrada')
  },
  { immediate: true },
)

const products = computed(() => {
  const list = data.value?.products ?? []
  return category.value === null ? list : list.filter((product) => product.categoryId === category.value)
})
const lines = computed(() => cartLines(cart.value, data.value?.products ?? []))
const units = computed(() => cartUnits(cart.value))
const total = computed(() => linesTotal(lines.value))
const showFilters = computed(() => (data.value?.categories.length ?? 0) > 1)

function nameOf(productId: string): string {
  return data.value?.products.find((product) => product.id === productId)?.name ?? 'El producto'
}

function update(productId: string, next: CartItem[]): void {
  const before = quantityOf(cart.value, productId)
  cart.value = next
  announcement.value = quantityAnnouncement(nameOf(productId), before, quantityOf(next, productId))
}

const increment = (productId: string) => update(productId, addOne(cart.value, productId))
const decrement = (productId: string) => update(productId, removeOne(cart.value, productId))
const remove = (productId: string) => update(productId, removeItem(cart.value, productId))

function placed(): void {
  cart.value = []
  notice.value = null
}

const chip =
  'inline-flex min-h-11 cursor-pointer items-center rounded-full border px-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const chipState = (active: boolean) =>
  active ? 'border-primary bg-primary text-on-primary' : 'border-outline bg-surface text-on-surface hover:bg-accent'
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface-container">
    <SkipLink />
    <main id="contenido" tabindex="-1" class="flex-1 focus-visible:outline-none">
      <!-- Cargando -->
      <div v-if="query.isPending.value" aria-busy="true">
        <h1 class="sr-only">Cargando la vitrina</h1>
        <div class="bg-primary">
          <div class="mx-auto flex w-full max-w-6xl items-center gap-gutter-md px-page-margin py-gutter-lg md:px-gutter-xl">
            <SkeletonBlock shape="circle" label="Cargando la vitrina" />
            <div class="w-full max-w-sm"><SkeletonBlock :lines="2" /></div>
          </div>
        </div>
        <div class="mx-auto grid w-full max-w-6xl grid-cols-2 gap-gutter-md px-page-margin py-gutter-lg md:grid-cols-3 md:px-gutter-xl lg:grid-cols-4">
          <SkeletonBlock v-for="index in 8" :key="index" shape="block" class="h-56" label="" />
        </div>
      </div>

      <!-- Tienda no encontrada -->
      <div v-else-if="notFound" class="mx-auto w-full max-w-2xl px-page-margin py-section-sm">
        <EmptyState
          title-tag="h1"
          :icon="Store"
          title="Tienda no encontrada"
          description="Revisa el enlace o pídele uno nuevo a la tienda."
        >
          <template #action>
            <AppButton variant="secondary" to="/">Conocer DigitalizaTuPyme</AppButton>
          </template>
        </EmptyState>
      </div>

      <!-- Error de red -->
      <div v-else-if="failed" class="mx-auto w-full max-w-2xl px-page-margin py-section-sm">
        <h1 class="sr-only">Vitrina</h1>
        <ErrorState
          title="No pudimos cargar la vitrina"
          :retrying="query.isFetching.value"
          @retry="query.refetch()"
        />
      </div>

      <!-- Vitrina -->
      <template v-else-if="data">
        <StorefrontHeader :store="data.store" />
        <section
          aria-labelledby="storefront-products-title"
          class="mx-auto flex w-full max-w-6xl flex-col gap-gutter-md px-page-margin py-gutter-lg md:px-gutter-xl"
        >
          <h2 id="storefront-products-title" class="font-headline text-title-lg text-on-surface">Productos</h2>

          <div v-if="showFilters" role="group" aria-label="Filtrar por categoría" class="flex flex-wrap gap-gutter-sm">
            <button
              type="button"
              :class="[chip, chipState(category === null)]"
              :aria-pressed="category === null"
              @click="category = null"
            >
              Todos
            </button>
            <button
              v-for="item in data.categories"
              :key="item.id"
              type="button"
              :class="[chip, chipState(category === item.id)]"
              :aria-pressed="category === item.id"
              @click="category = item.id"
            >
              {{ item.name }}
            </button>
          </div>

          <p
            v-if="notice"
            role="status"
            class="rounded-md border border-outline-variant bg-surface p-gutter-md font-body text-body-sm text-on-surface"
          >
            {{ notice }}
          </p>

          <EmptyState
            v-if="data.products.length === 0"
            :icon="PackageSearch"
            title="Esta tienda todavía no tiene productos a la venta"
            description="Vuelve pronto para ver sus novedades."
          />
          <ul v-else aria-label="Productos de la tienda" class="grid grid-cols-2 gap-gutter-sm md:grid-cols-3 md:gap-gutter-md lg:grid-cols-4">
            <li v-for="product in products" :key="product.id">
              <StorefrontProductCard
                :product="product"
                :quantity="quantityOf(cart, product.id)"
                @increment="increment(product.id)"
                @decrement="decrement(product.id)"
              />
            </li>
          </ul>
        </section>

        <CartBar v-if="units > 0" :units="units" :total-clp="total" @open="dialogOpen = true" />
        <CheckoutDialog
          v-model:open="dialogOpen"
          :slug="slug"
          :store="data.store"
          :lines="lines"
          @increment="increment"
          @decrement="decrement"
          @remove="remove"
          @placed="placed"
        />
      </template>

      <p class="sr-only" aria-live="polite">{{ announcement }}</p>
    </main>

    <footer :class="['border-t border-outline-variant bg-surface', units > 0 && data ? 'pb-24' : '']">
      <div
        class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-gutter-sm px-page-margin py-gutter-md font-body text-body-sm text-on-surface-variant md:px-gutter-xl"
      >
        <RouterLink to="/privacidad" class="inline-flex min-h-11 items-center underline focus-visible:outline-2 focus-visible:outline-primary">
          Política de privacidad
        </RouterLink>
        <RouterLink to="/" class="inline-flex min-h-11 items-center underline focus-visible:outline-2 focus-visible:outline-primary">
          Hecho con DigitalizaTuPyme
        </RouterLink>
      </div>
    </footer>
  </div>
</template>
