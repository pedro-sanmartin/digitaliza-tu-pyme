<script setup lang="ts">
import { Frown, Gauge, Meh, Smile } from '@lucide/vue'
import { AppCard, ErrorState, KpiCard, SkeletonBlock } from '@/shared/ui'
import { formatNps, formatTicketDate, responsesLabel } from '../lib/support'
import { useNpsSummary } from '../queries'

/** Resumen del NPS de los últimos 90 días para el equipo (spec 4D-1, alcance 9). */
const summary = useNpsSummary()
</script>

<template>
  <AppCard as="section" padding="lg" aria-labelledby="nps-summary-title" class="flex flex-col gap-gutter-md">
    <div class="flex flex-col gap-gutter-xs">
      <h2 id="nps-summary-title" class="font-headline text-title-lg text-on-surface">Satisfacción (NPS)</h2>
      <p class="font-body text-body-md text-on-surface-variant">
        Últimos {{ summary.data.value?.days ?? 90 }} días. Promotores responden 9–10, pasivos 7–8 y detractores 0–6.
      </p>
    </div>
    <SkeletonBlock v-if="summary.isPending.value" :lines="2" label="Cargando el NPS…" />
    <ErrorState
      v-else-if="summary.isError.value"
      title="No pudimos cargar el NPS"
      :retrying="summary.isFetching.value"
      @retry="summary.refetch()"
    />
    <template v-else-if="summary.data.value">
      <div class="grid grid-cols-2 gap-gutter-md lg:grid-cols-4">
        <KpiCard label="NPS" :value="formatNps(summary.data.value.score)" :icon="Gauge" :hint="responsesLabel(summary.data.value.responses)" />
        <KpiCard label="Promotores" :value="summary.data.value.promoters" :icon="Smile" />
        <KpiCard label="Pasivos" :value="summary.data.value.passives" :icon="Meh" />
        <KpiCard label="Detractores" :value="summary.data.value.detractors" :icon="Frown" />
      </div>
      <div v-if="summary.data.value.comments.length > 0" class="flex flex-col gap-gutter-sm">
        <h3 class="font-label text-label-md text-on-surface-variant">Últimos comentarios</h3>
        <ul class="flex flex-col gap-gutter-sm">
          <li
            v-for="(item, index) in summary.data.value.comments"
            :key="index"
            class="flex flex-col gap-gutter-xs rounded-md border border-outline-variant bg-surface p-gutter-md"
          >
            <p class="font-body text-body-md break-words whitespace-pre-line text-on-surface">“{{ item.comment }}”</p>
            <p class="font-body text-body-sm text-on-surface-variant">
              {{ item.score }}/10 · {{ item.store }} · <time :datetime="item.createdAt">{{ formatTicketDate(item.createdAt) }}</time>
            </p>
          </li>
        </ul>
      </div>
    </template>
  </AppCard>
</template>
