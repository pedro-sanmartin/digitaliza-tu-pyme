<script setup lang="ts">
import { computed } from 'vue'
import { CalendarClock, Check, Sparkles } from '@lucide/vue'
import { AppBadge, AppCard, ErrorState, SkeletonBlock } from '@/shared/ui'
import { advancedPlanOf, noticeText, planFeatures, priceLabel, validityText } from '../lib/plans'
import { useMySubscription, usePlans } from '../queries'

/**
 * "Mi plan" en `/cuenta` (spec 4A-1): el plan, su precio, la vigencia, lo que incluye y, en el plan
 * gratuito, lo que suma el Plan Emprendedor. Los pagos (spec 4B-1) llegan por slots desde la página:
 * `notice` (resultado al volver de WebPay) arriba y el slot por defecto (pagar e historial) al final.
 */
const mine = useMySubscription()
const plans = usePlans()

const data = computed(() => mine.data.value)
const upgrade = computed(() => {
  const advanced = advancedPlanOf(plans.data.value)
  return data.value && advanced && data.value.plan.code !== advanced.code ? advanced : undefined
})
const paid = computed(() => (data.value?.plan.monthlyPriceClp ?? 0) > 0)
</script>

<template>
  <AppCard id="mi-plan" as="section" padding="lg" aria-labelledby="cuenta-plan" class="flex scroll-mt-24 flex-col gap-gutter-md">
    <h2 id="cuenta-plan" class="font-headline text-title-lg text-on-surface">Mi plan</h2>
    <slot name="notice" />
    <SkeletonBlock v-if="mine.isPending.value" :lines="3" label="Cargando tu plan…" />
    <ErrorState
      v-else-if="mine.isError.value"
      title="No pudimos cargar tu plan"
      :retrying="mine.isFetching.value"
      @retry="mine.refetch()"
    />
    <template v-else-if="data">
      <div class="flex flex-wrap items-center gap-gutter-sm" data-plan="current">
        <p class="font-headline text-title-lg font-semibold text-on-surface">{{ data.plan.name }}</p>
        <AppBadge :tone="paid ? 'success' : 'neutral'">{{ priceLabel(data.plan) }}</AppBadge>
      </div>
      <p class="inline-flex items-center gap-gutter-sm font-body text-body-md text-on-surface-variant" data-plan-validity>
        <CalendarClock class="size-5 shrink-0" aria-hidden="true" />
        {{ validityText(data.subscription) }}
      </p>
      <p
        v-if="data.notice"
        role="status"
        class="rounded-md border border-error px-gutter-md py-gutter-sm font-body text-body-md text-error"
        data-plan-notice
      >
        {{ noticeText(data.notice, data.plan) }}.
        <template v-if="data.notice.kind === 'expired'">
          Tus productos siguen en tu catálogo; si tenías más de {{ data.plan.productLimit }} publicados, quedaron visibles los más vendidos.
        </template>
      </p>

      <div class="flex flex-col gap-gutter-sm">
        <h3 class="font-label text-label-lg text-on-surface">Incluye</h3>
        <ul class="flex flex-col gap-gutter-xs">
          <li v-for="feature in planFeatures(data.plan)" :key="feature" class="flex items-start gap-gutter-sm font-body text-body-md text-on-surface">
            <Check class="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
            {{ feature }}
          </li>
        </ul>
      </div>

      <div v-if="upgrade" class="flex flex-col gap-gutter-sm rounded-md bg-surface-container p-gutter-md" data-plan="upgrade">
        <p class="inline-flex items-center gap-gutter-sm font-label text-label-lg text-on-surface">
          <Sparkles class="size-5 shrink-0 text-primary" aria-hidden="true" />
          {{ upgrade.name }} · {{ priceLabel(upgrade) }}
        </p>
        <ul class="flex flex-col gap-gutter-xs">
          <li v-for="feature in planFeatures(upgrade)" :key="feature" class="flex items-start gap-gutter-sm font-body text-body-sm text-on-surface-variant">
            <Check class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            {{ feature }}
          </li>
        </ul>
      </div>
      <slot />
    </template>
  </AppCard>
</template>
