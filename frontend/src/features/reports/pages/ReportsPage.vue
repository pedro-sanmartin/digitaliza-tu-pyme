<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Banknote, Lock, ReceiptText, Star, Wallet } from '@lucide/vue'
import { ApiError } from '@/app/http'
import { useMyStore } from '@/features/store'
import { rangeText } from '@/shared/lib/calendar'
import { saveFile } from '@/shared/lib/download'
import { formatCLP } from '@/shared/lib/format'
import { AppCard, ErrorState, KpiCard, SalesBarChart, SkeletonBlock } from '@/shared/ui'
import { reportsApi, type ReportRequest } from '../api/reports.api'
import ChannelsCard from '../components/ChannelsCard.vue'
import PeriodSelector from '../components/PeriodSelector.vue'
import PlanDialog from '../components/PlanDialog.vue'
import ReportActions from '../components/ReportActions.vue'
import TopProductsCard from '../components/TopProductsCard.vue'
import {
  PERIOD_HEADERS,
  periodLabel,
  queryFromRequest,
  rangeErrorsFrom,
  requestFromQuery,
  salesTrend,
  seriesBars,
  shareLink,
  shareText,
  todayInChile,
  unitsLabel,
  validateRange,
  type RangeErrors,
} from '../lib/reports'
import { useSalesReport } from '../queries'

/**
 * Reportes de ventas (spec 3C-2, mockup P7) sobre la API de 3C-1. El `h1` "Reportes" lo pone el header
 * del shell (spec 0D-1). El período vive en la URL (decisión 1); lo avanzado depende del plan (D-08).
 */
const route = useRoute()
const router = useRouter()
const store = useMyStore()

const today = todayInChile()
const request = computed(() => requestFromQuery(route.query))
/** Un rango personalizado inválido escrito en la URL se corrige en el formulario sin pedirlo a la API. */
const urlErrors = computed<RangeErrors>(() => {
  const { period, from, to } = request.value
  return period === 'custom' && from && to ? validateRange(from, to, today) : {}
})
const urlInvalid = computed(() => Object.keys(urlErrors.value).length > 0)
const report = useSalesReport(request, () => !urlInvalid.value)
const data = computed(() => report.data.value)

/** Plan conocido por la última respuesta; `null` antes de la primera. */
const advanced = ref<boolean | null>(null)
watch(
  data,
  (value) => {
    if (value) advanced.value = value.plan.advancedReports
  },
  { immediate: true },
)

const apiError = computed(() => (report.error.value instanceof ApiError ? report.error.value : null))
const invalidRange = computed(() => urlInvalid.value || apiError.value?.status === 422)
const serverErrors = computed<RangeErrors>(() => {
  if (urlInvalid.value) return urlErrors.value
  return apiError.value?.status === 422 ? rangeErrorsFrom(apiError.value.errors) : {}
})

const notice = ref<string | null>(null)
const planOpen = ref(false)

// Una URL con un período del Plan Emprendedor en el plan gratuito: el servidor responde 403 y se vuelve a 7 días.
watch(apiError, (error) => {
  if (error?.status !== 403) return
  advanced.value = false
  notice.value = `${periodLabel(request.value.period)} es parte del Plan Emprendedor: te mostramos los últimos 7 días.`
  void router.replace({ name: 'reportes' })
})

const loading = computed(() => report.isPending.value && !report.isError.value && !urlInvalid.value)
const failed = computed(() => report.isError.value && !invalidRange.value && apiError.value?.status !== 403)
const shown = computed(() => (invalidRange.value ? undefined : data.value))

const range = computed(() => (shown.value ? rangeText(shown.value.period.from, shown.value.period.to) : ''))
const trend = computed(() => (shown.value ? salesTrend(shown.value.comparison) : {}))
const bars = computed(() => (shown.value ? seriesBars(shown.value.series) : []))
const granularityText = computed(() => {
  const granularity = shown.value?.series.granularity
  return granularity === 'week' ? 'Por semana' : granularity === 'month' ? 'Por mes' : 'Por día'
})
const storeName = computed(() => store.data.value?.name ?? '')
const shareHref = computed(() => (shown.value && storeName.value ? shareLink(shareText(storeName.value, shown.value)) : null))

function select(next: ReportRequest): void {
  notice.value = null
  void router.push({ name: 'reportes', query: queryFromRequest(next) })
}

const exporting = ref(false)
const exportError = ref<string | null>(null)

/** CSV del período con el token de la sesión (alcance 7), como el inventario (2B-2). */
async function download(): Promise<void> {
  if (exporting.value) return
  exporting.value = true
  exportError.value = null
  notice.value = null
  try {
    const { blob, filename } = await reportsApi.exportCsv(request.value)
    const name = filename ?? 'ventas.csv'
    saveFile(blob, name)
    notice.value = `Descargaste ${name}.`
  } catch (cause) {
    exportError.value =
      cause instanceof ApiError && cause.status < 500 ? cause.detail : 'No pudimos descargar tus ventas. Intenta nuevamente.'
  } finally {
    exporting.value = false
  }
}

function print(): void {
  window.print()
}
</script>

<template>
  <div class="flex flex-col gap-gutter-lg">
    <!-- Encabezado del reporte impreso: en pantalla lo dice el header del shell. -->
    <div class="hidden print:block">
      <p class="font-headline text-headline-md text-on-surface">{{ storeName }}</p>
      <p class="font-body text-body-lg text-on-surface">Reporte de ventas · {{ range }}</p>
    </div>

    <section aria-label="Período" class="flex flex-col gap-gutter-md print:hidden">
      <PeriodSelector
        :request="request"
        :advanced="advanced"
        :today="today"
        :server-errors="serverErrors"
        @select="select"
        @locked="planOpen = true"
      />
      <div class="flex flex-col gap-gutter-sm md:flex-row md:items-center md:justify-between md:gap-gutter-md">
        <p v-if="range" class="font-body text-body-md text-on-surface-variant" role="status" data-range>{{ range }}</p>
        <ReportActions
          v-if="shown"
          class="hidden md:flex md:justify-end"
          :advanced="shown.plan.advancedReports"
          :exporting="exporting"
          :share-href="shareHref"
          @download="download"
          @locked="planOpen = true"
          @print="print"
        />
      </div>
    </section>

    <div aria-live="polite" class="print:hidden">
      <p v-if="notice" class="rounded-md bg-accent px-gutter-md py-gutter-sm font-body text-body-md text-on-accent" data-report-notice>
        {{ notice }}
      </p>
    </div>
    <p v-if="exportError" role="alert" class="rounded-md border border-error px-gutter-md py-gutter-sm font-body text-body-md text-error">
      {{ exportError }}
    </p>

    <div v-if="loading" class="flex flex-col gap-gutter-lg" aria-busy="true">
      <div class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4">
        <SkeletonBlock v-for="index in 4" :key="index" shape="block" :label="index === 1 ? 'Cargando el reporte' : undefined" />
      </div>
      <SkeletonBlock shape="block" class="h-64" />
    </div>

    <ErrorState
      v-else-if="failed"
      title="No pudimos cargar tu reporte"
      :message="apiError?.detail ?? 'Intenta nuevamente en unos minutos.'"
      :retrying="report.isFetching.value"
      @retry="report.refetch()"
    />

    <p v-else-if="invalidRange" class="font-body text-body-md text-on-surface-variant">
      Revisa las fechas del período para ver el reporte.
    </p>

    <div v-else-if="shown" :class="['flex flex-col gap-gutter-lg', report.isFetching.value ? 'opacity-70' : '']" :aria-busy="report.isFetching.value">
      <section aria-label="Indicadores del período" class="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4">
        <KpiCard label="Ventas totales" :value="formatCLP(shown.summary.salesClp)" :icon="Wallet" :trend="trend.trend" :hint="trend.hint">
          <p v-if="!shown.plan.advancedReports" class="flex items-start gap-gutter-xs font-body text-body-sm text-on-surface-variant" data-locked>
            <Lock class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Comparación en el Plan Emprendedor
          </p>
        </KpiCard>
        <KpiCard label="Pedidos" :value="shown.summary.orders" :icon="ReceiptText" hint="Sin contar los cancelados" />
        <KpiCard
          label="Ticket promedio"
          :value="shown.summary.averageTicketClp === null ? '—' : formatCLP(shown.summary.averageTicketClp)"
          :icon="Banknote"
        />
        <KpiCard
          label="Producto más vendido"
          :value="shown.summary.topProduct?.name ?? 'Sin ventas'"
          :icon="Star"
          :hint="shown.summary.topProduct ? unitsLabel(shown.summary.topProduct.units) : undefined"
        />
      </section>

      <div class="grid grid-cols-1 gap-gutter-lg lg:grid-cols-3 print:grid-cols-1">
        <AppCard as="section" aria-labelledby="sales-chart-title" class="break-inside-avoid lg:col-span-2 print:col-span-1">
          <template #header>
            <div class="flex flex-col">
              <h2 id="sales-chart-title" class="font-headline text-title-lg text-on-surface">Ventas del período</h2>
              <p class="font-body text-body-sm text-on-surface-variant">{{ granularityText }}</p>
            </div>
            <p class="text-right font-body text-body-sm text-on-surface-variant">
              Total
              <span class="block font-mono text-title-md font-semibold text-on-surface tabular-nums">{{ formatCLP(shown.summary.salesClp) }}</span>
            </p>
          </template>
          <SalesBarChart
            :bars="bars"
            :caption="`Ventas ${range.charAt(0).toLowerCase()}${range.slice(1)}`"
            :period-header="PERIOD_HEADERS[shown.series.granularity]"
            empty-text="Todavía no tienes ventas en este período."
          />
        </AppCard>
        <TopProductsCard :products="shown.topProducts" />
      </div>

      <ChannelsCard :channels="shown.channels" @discover="planOpen = true" />

      <ReportActions
        class="flex-col *:w-full md:hidden"
        :advanced="shown.plan.advancedReports"
        :exporting="exporting"
        :share-href="shareHref"
        @download="download"
        @locked="planOpen = true"
        @print="print"
      />
    </div>

    <PlanDialog v-model:open="planOpen" />
  </div>
</template>
