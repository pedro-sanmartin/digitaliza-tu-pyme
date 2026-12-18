<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { TrendingDown, TrendingUp } from '@lucide/vue'
import { formatNumber } from '../lib/format'
import type { IconComponent, KpiTrend } from './types'

const props = withDefaults(
  defineProps<{
    label: string
    /** Número (se formatea con miles es-CL) o texto ya formateado, p. ej. formatCLP(…). */
    value: string | number
    icon?: IconComponent
    trend?: KpiTrend
    hint?: string
    /** Si se indica, toda la tarjeta es un enlace. */
    to?: RouteLocationRaw
  }>(),
  { icon: undefined, trend: undefined, hint: undefined, to: undefined },
)

const displayValue = computed(() =>
  typeof props.value === 'number' ? formatNumber(props.value) : props.value,
)

const trendText = computed(() => (props.trend ? `${formatNumber(props.trend.percent)} %` : ''))
</script>

<template>
  <component
    :is="to ? RouterLink : 'article'"
    v-bind="to ? { to } : {}"
    :class="[
      'flex h-full items-start justify-between gap-gutter-md rounded-lg border border-outline-variant bg-surface p-gutter-md shadow-sm md:p-gutter-lg',
      to
        ? 'cursor-pointer transition-shadow duration-state-change ease-state-change hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
        : '',
    ]"
  >
    <div class="flex min-w-0 flex-col gap-gutter-xs">
      <span class="font-label text-label-md text-on-surface-variant">{{ label }}</span>
      <span class="font-mono text-headline-md font-semibold text-on-surface tabular-nums">{{ displayValue }}</span>
      <div v-if="trend || hint" class="flex flex-wrap items-center gap-gutter-sm">
        <span
          v-if="trend"
          :class="[
            'inline-flex items-center gap-gutter-xs rounded-full px-gutter-sm py-0.5 font-label text-label-sm font-semibold',
            trend.direction === 'up'
              ? 'bg-secondary-container text-on-secondary-container'
              : 'bg-surface text-error border border-error',
          ]"
        >
          <component
            :is="trend.direction === 'up' ? TrendingUp : TrendingDown"
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span class="sr-only">{{ trend.direction === 'up' ? 'Aumento de' : 'Baja de' }}</span>
          <span>{{ trendText }}</span>
        </span>
        <span v-if="hint" class="font-body text-body-sm text-on-surface-variant">{{ hint }}</span>
      </div>
      <!-- Acción secundaria (p. ej. "Mejorar plan"); solo en tarjetas sin `to`: un enlace no puede contener un botón. -->
      <slot v-if="!to" />
    </div>
    <span
      v-if="icon"
      class="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"
    >
      <component :is="icon" class="size-5" aria-hidden="true" />
    </span>
  </component>
</template>
