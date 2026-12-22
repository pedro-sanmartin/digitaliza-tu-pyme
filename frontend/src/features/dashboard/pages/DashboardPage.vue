<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle, ArrowRight, ChartColumn, Package, Plus, ReceiptText, Wallet } from '@lucide/vue'
import { UpgradeDialog } from '@/features/catalog'
import { SetupProgressCard } from '@/features/onboarding'
import { useMyStore } from '@/features/store'
import { StorefrontShareCard } from '@/features/storefront'
import { NpsCard } from '@/features/support'
import { formatCLP } from '@/shared/lib/format'
import { AppButton, ErrorState, KpiCard, SkeletonBlock } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'
import RecentOrders from '../components/RecentOrders.vue'
import WeekSalesChart from '../components/WeekSalesChart.vue'
import { alertsHint, alertsLink, atProductLimit, productsHint, salesTrend } from '../lib/dashboard'
import { useDashboard } from '../queries'

/**
 * Inicio (spec 2C-1, mockup P3). En Inicio el header muestra la marca, así que el saludo es el h1
 * (spec 0D-1). La tarjeta del onboarding sale al completarlo; "Tu vitrina" la reemplaza (decisión 5 de 2C-1,
 * decisión 4 de 3B-2).
 */
const session = useSessionStore()
const store = useMyStore()
const dashboard = useDashboard(computed(() => store.data.value !== undefined))

const data = computed(() => dashboard.data.value)
const ready = computed(() => store.data.value?.onboardingStatus === 'completo')
const trend = computed(() => (data.value ? salesTrend(data.value.sales) : undefined))
const limitReached = computed(() => (data.value ? atProductLimit(data.value.products) : false))

const loading = computed(() => store.isPending.value || (dashboard.isPending.value && !dashboard.isError.value))
const failed = computed(
  () => (store.isError.value && !store.data.value) || (dashboard.isError.value && !dashboard.data.value),
)
const retrying = computed(() => store.isFetching.value || dashboard.isFetching.value)
const upgradeOpen = ref(false)

function retry(): void {
  if (store.isError.value) void store.refetch()
  void dashboard.refetch()
}
</script>

<template>
  <!-- 5A-2 (ajuste 5): desde 1280 px el Inicio usa todo el alto: la fila principal se estira hasta abajo. -->
  <div class="flex flex-col gap-gutter-lg xl:flex-1 xl:gap-gutter-md 2xl:gap-gutter-lg">
    <!-- 5A-2 (ajuste 2): en escritorio los accesos rápidos van a la derecha del saludo y se ahorra una fila. -->
    <div class="flex flex-col gap-gutter-md xl:flex-row xl:items-end xl:justify-between">
      <header class="flex flex-col gap-gutter-xs">
        <h1 class="font-headline text-headline-md text-on-surface">Hola, {{ session.user?.name }}</h1>
        <p class="font-body text-body-md text-on-surface-variant">Así va tu negocio hoy</p>
      </header>

      <section
        v-if="!loading && !failed && data && store.data.value"
        aria-labelledby="quick-actions-title"
        class="flex flex-col gap-gutter-sm xl:items-end"
      >
        <h2 id="quick-actions-title" class="sr-only">Accesos rápidos</h2>
        <div class="flex flex-wrap gap-gutter-sm xl:justify-end">
          <AppButton
            :variant="ready ? 'primary' : 'secondary'"
            :icon="Plus"
            :to="{ name: 'producto-nuevo' }"
            :disabled="limitReached"
            :aria-describedby="limitReached ? 'dashboard-limit' : undefined"
          >
            Agregar producto
          </AppButton>
          <AppButton variant="secondary" :icon="ReceiptText" :to="{ name: 'pedidos' }">Ver pedidos</AppButton>
          <AppButton variant="secondary" :icon="ChartColumn" :to="{ name: 'reportes' }">Ver reportes</AppButton>
        </div>
        <p v-if="limitReached" id="dashboard-limit" class="font-body text-body-sm text-on-surface-variant xl:text-right">
          Llegaste al límite de tu {{ data.products.planName }}: no puedes agregar más productos por ahora.
        </p>
      </section>
    </div>

    <div v-if="loading" class="flex flex-col gap-gutter-lg" aria-busy="true">
      <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
        <SkeletonBlock v-for="index in 4" :key="index" shape="block" :label="index === 1 ? 'Cargando el resumen' : undefined" />
      </div>
      <div class="grid grid-cols-1 gap-gutter-md lg:grid-cols-3">
        <SkeletonBlock shape="block" class="lg:col-span-2" />
        <SkeletonBlock shape="block" />
      </div>
    </div>

    <ErrorState
      v-else-if="failed"
      title="No pudimos cargar tu resumen"
      :retrying="retrying"
      @retry="retry"
    />

    <template v-else-if="data && store.data.value">
      <div v-if="!ready" class="w-full max-w-2xl">
        <SetupProgressCard :step="store.data.value.onboardingStep ?? 1" />
      </div>

      <section aria-label="Indicadores del día" class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4 2xl:gap-gutter-lg">
        <KpiCard
          label="Ventas hoy"
          :value="formatCLP(data.sales.todayClp)"
          :icon="Wallet"
          :trend="trend?.trend"
          :hint="trend?.hint"
        />
        <KpiCard
          label="Pedidos pendientes"
          :value="data.pendingOrders"
          :icon="ReceiptText"
          hint="Nuevos y en preparación"
          :to="{ name: 'pedidos' }"
        />
        <KpiCard label="Productos" :value="data.products.used" :icon="Package" :hint="productsHint(data.products)">
          <button
            v-if="data.products.limit !== null"
            type="button"
            class="inline-flex min-h-11 cursor-pointer items-center gap-1 self-start rounded-sm font-label text-label-md font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            @click="upgradeOpen = true"
          >
            Mejorar plan
            <ArrowRight class="size-4" aria-hidden="true" />
          </button>
        </KpiCard>
        <KpiCard
          label="Alertas de stock"
          :value="data.stockAlerts.total"
          :icon="AlertTriangle"
          :hint="alertsHint(data.stockAlerts)"
          :to="alertsLink(data.stockAlerts)"
        />
      </section>

      <!--
        5A-2 (ajuste 2): desde 1280 px, ventas, últimos pedidos y "Tu vitrina" en una sola fila (12 columnas:
        4 + 4 + 4: con columnas más angostas los pedidos se parten en muchas líneas), sin scroll general. Entre 1024 y 1279 px el gráfico va a todo el
        ancho y debajo los pedidos junto a la vitrina; en el celular, una columna.
      -->
      <div :class="['grid grid-cols-1 gap-gutter-md lg:grid-cols-2 xl:flex-1 2xl:gap-gutter-lg', ready ? 'xl:grid-cols-12' : 'xl:grid-cols-3']">
        <WeekSalesChart :class="['lg:col-span-2', ready ? 'xl:col-span-4' : 'xl:col-span-2']" :week="data.week" />
        <RecentOrders :class="ready ? 'xl:col-span-4' : 'lg:col-span-2 xl:col-span-1'" :orders="data.recentOrders" />
        <!-- Decisión 4 de 3B-2. D-22: la vitrina muestra solo productos publicados (la tarjeta lo avisa). -->
        <StorefrontShareCard
          v-if="ready"
          class="xl:col-span-4"
          :name="store.data.value.name"
          :slug="store.data.value.slug"
          :activated="store.data.value.activated"
        />
      </div>

      <!--
        Encuesta NPS (spec 4D-1): solo cuando la API dice que corresponde. 5A-2: va al final; en escritorio flota
        abajo a la derecha y no empuja el resto del Inicio.
      -->
      <NpsCard />
    </template>

    <UpgradeDialog v-model:open="upgradeOpen" />
  </div>
</template>
