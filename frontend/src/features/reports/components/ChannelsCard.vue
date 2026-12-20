<script setup lang="ts">
import { computed } from 'vue'
import { donutSegments } from '@/shared/lib/charts'
import { formatCLP, formatNumber } from '@/shared/lib/format'
import { AppCard } from '@/shared/ui'
import type { SalesReport } from '../api/reports.api'
import { CHANNEL_COLORS, CHANNEL_LABELS, ordersLabel } from '../lib/reports'
import LockedFeature from './LockedFeature.vue'

/**
 * "Ventas por canal" (decisión 2, D-13): dona SVG decorativa y la leyenda en texto, que es la información.
 * En el plan gratuito (`channels` en `null`) se muestra bloqueada (decisión 3).
 */
const props = defineProps<{ channels: SalesReport['channels'] }>()
const emit = defineEmits<{ discover: [] }>()

const RADIUS = 48
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const total = computed(() => (props.channels ?? []).reduce((sum, channel) => sum + channel.totalClp, 0))
const segments = computed(() => donutSegments((props.channels ?? []).map((channel) => channel.percent), CIRCUMFERENCE))
const main = computed(() => props.channels?.[0])
</script>

<template>
  <AppCard as="section" aria-labelledby="channels-title" class="break-inside-avoid">
    <template #header>
      <h2 id="channels-title" class="font-headline text-title-lg text-on-surface">Ventas por canal</h2>
    </template>

    <LockedFeature
      v-if="channels === null"
      description="Descubre si tus clientes te compran más en la tienda, por WhatsApp o en tu vitrina web."
      @discover="emit('discover')"
    />
    <p v-else-if="total === 0" class="py-gutter-lg text-center font-body text-body-md text-on-surface-variant">
      Todavía no tienes ventas en este período.
    </p>
    <div v-else class="flex flex-col items-center gap-gutter-lg sm:flex-row lg:flex-col xl:flex-row">
      <svg viewBox="0 0 120 120" class="size-40 shrink-0" aria-hidden="true" data-donut>
        <circle cx="60" cy="60" :r="RADIUS" fill="none" stroke-width="16" class="stroke-outline-variant" />
        <template v-for="(channel, index) in channels" :key="channel.channel">
          <circle
            v-if="channel.percent > 0"
            cx="60"
            cy="60"
            :r="RADIUS"
            fill="none"
            stroke-width="16"
            :class="CHANNEL_COLORS[channel.channel].stroke"
            :stroke-dasharray="`${segments[index]?.length ?? 0} ${CIRCUMFERENCE}`"
            :stroke-dashoffset="segments[index]?.offset ?? 0"
            transform="rotate(-90 60 60)"
          />
        </template>
        <text x="60" y="58" text-anchor="middle" class="fill-on-surface font-mono text-[18px] font-semibold">
          {{ main?.percent ?? 0 }}%
        </text>
        <text x="60" y="76" text-anchor="middle" class="fill-on-surface-variant font-body text-[9px]">
          {{ main ? CHANNEL_LABELS[main.channel] : '' }}
        </text>
      </svg>
      <ul class="flex w-full flex-col gap-gutter-sm" aria-label="Ventas por canal">
        <li
          v-for="channel in channels"
          :key="channel.channel"
          class="flex items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-sm last:border-0"
          :data-channel="channel.channel"
        >
          <span class="flex min-w-0 items-center gap-gutter-sm">
            <span :class="['size-3 shrink-0 rounded-full', CHANNEL_COLORS[channel.channel].fill]" aria-hidden="true"></span>
            <span class="flex flex-col">
              <span class="font-body text-body-md text-on-surface">{{ CHANNEL_LABELS[channel.channel] }}</span>
              <span class="font-body text-body-sm text-on-surface-variant">
                {{ formatCLP(channel.totalClp) }} · {{ channel.orders === 0 ? 'Sin pedidos' : ordersLabel(channel.orders) }}
              </span>
            </span>
          </span>
          <span class="font-mono text-title-md font-semibold text-on-surface tabular-nums">{{ formatNumber(channel.percent) }} %</span>
        </li>
      </ul>
    </div>
  </AppCard>
</template>
