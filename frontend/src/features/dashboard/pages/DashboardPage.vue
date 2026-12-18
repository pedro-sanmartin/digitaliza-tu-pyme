<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle, ArrowRight, ChartColumn, MessageCircle, Package, Plus, ReceiptText, Wallet } from '@lucide/vue'
import { UpgradeDialog } from '@/features/catalog'
import { SetupProgressCard } from '@/features/onboarding'
import { storefrontUrl, useMyStore, whatsappShareUrl } from '@/features/store'
import { formatCLP } from '@/shared/lib/format'
import { AppButton, ErrorState, KpiCard, SkeletonBlock } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'
import RecentOrders from '../components/RecentOrders.vue'
import WeekSalesChart from '../components/WeekSalesChart.vue'
import { alertsHint, alertsLink, atProductLimit, productsHint, salesTrend } from '../lib/dashboard'
import { useDashboard } from '../queries'

/**
 * Inicio (spec 2C-1, mockup P3). En Inicio el header muestra la marca, así que el saludo es el h1
 * (spec 0D-1). La tarjeta del onboarding sale al completarlo; "Compartir catálogo" la reemplaza (decisión 5).
 */
const session = useSessionStore()
const store = useMyStore()
const dashboard = useDashboard(computed(() => store.data.value !== undefined))

const data = computed(() => dashboard.data.value)
const ready = computed(() => store.data.value?.onboardingStatus === 'completo')
const trend = computed(() => (data.value ? salesTrend(data.value.sales) : undefined))
const limitReached = computed(() => (data.value ? atProductLimit(data.value.products) : false))
const shareUrl = computed(() => {
  const value = store.data.value
  return value ? whatsappShareUrl(value.name, storefrontUrl(value.slug)) : undefined
})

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
  <div class="flex flex-col gap-gutter-lg">
    <header class="flex flex-col gap-gutter-xs">
      <h1 class="font-headline text-headline-md text-on-surface">Hola, {{ session.user?.name }}</h1>
      <p class="font-body text-body-md text-on-surface-variant">Así va tu negocio hoy</p>
    </header>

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

      <section aria-label="Indicadores del día" class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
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

      <section aria-labelledby="quick-actions-title" class="flex flex-col gap-gutter-sm">
        <h2 id="quick-actions-title" class="sr-only">Accesos rápidos</h2>
        <div class="flex flex-wrap gap-gutter-sm">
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
          <AppButton v-if="ready && shareUrl" variant="secondary" :icon="MessageCircle" :href="shareUrl">
            Compartir catálogo
          </AppButton>
          <AppButton variant="secondary" :icon="ChartColumn" :to="{ name: 'reportes' }">Ver reportes</AppButton>
        </div>
        <p v-if="limitReached" id="dashboard-limit" class="font-body text-body-sm text-on-surface-variant">
          Llegaste al límite de tu {{ data.products.planName }}: no puedes agregar más productos por ahora.
        </p>
        <!-- D-22: la vitrina muestra solo productos publicados. -->
        <p v-if="ready && !store.data.value.activated" class="font-body text-body-sm text-on-surface-variant">
          Publica al menos un producto para que tus clientes lo vean en tu catálogo.
        </p>
      </section>

      <div class="grid grid-cols-1 gap-gutter-md lg:grid-cols-3">
        <WeekSalesChart class="lg:col-span-2" :week="data.week" />
        <RecentOrders :orders="data.recentOrders" />
      </div>
    </template>

    <UpgradeDialog v-model:open="upgradeOpen" />
  </div>
</template>
