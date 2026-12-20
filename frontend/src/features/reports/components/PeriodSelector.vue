<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Lock } from '@lucide/vue'
import { AppButton, InputField } from '@/shared/ui'
import type { ApiPeriod, ReportRequest } from '../api/reports.api'
import { PERIOD_OPTIONS, validateRange, type RangeErrors } from '../lib/reports'

/**
 * Selector de período (decisión 1): botones con `aria-pressed` y, en "Personalizado", dos fechas con
 * "Aplicar". En el plan gratuito los períodos avanzados llevan candado y piden el aviso del plan.
 */
const props = defineProps<{
  request: ReportRequest
  /** `null` mientras no se conoce el plan (primera carga). */
  advanced: boolean | null
  /** Hoy en Chile (`AAAA-MM-DD`): el máximo de "Hasta". */
  today: string
  /** Errores del servidor (422) en las fechas. */
  serverErrors: RangeErrors
}>()

const emit = defineEmits<{ select: [request: ReportRequest]; locked: [] }>()

const customOpen = ref(props.request.period === 'custom')
const from = ref(props.request.from ?? '')
const to = ref(props.request.to ?? '')
const localErrors = ref<RangeErrors>({})

watch(
  () => props.request,
  (request) => {
    customOpen.value = request.period === 'custom'
    if (request.period === 'custom') {
      from.value = request.from ?? ''
      to.value = request.to ?? ''
    }
    localErrors.value = {}
  },
)

const errors = computed<RangeErrors>(() => ({
  from: localErrors.value.from ?? props.serverErrors.from,
  to: localErrors.value.to ?? props.serverErrors.to,
}))

const isLocked = (key: ApiPeriod): boolean => props.advanced === false && key !== '7d'
const pressed = (key: ApiPeriod): boolean => (customOpen.value ? key === 'custom' : props.request.period === key)

function choose(key: ApiPeriod): void {
  if (isLocked(key)) {
    emit('locked')
    return
  }
  if (key === 'custom') {
    customOpen.value = true
    return
  }
  customOpen.value = false
  if (key !== props.request.period) emit('select', { period: key })
}

function apply(): void {
  const found = validateRange(from.value, to.value, props.today)
  localErrors.value = found
  if (found.from || found.to) return
  emit('select', { period: 'custom', from: from.value, to: to.value })
}
</script>

<template>
  <div class="flex flex-col gap-gutter-md">
    <div role="group" aria-label="Período del reporte" class="flex flex-wrap gap-gutter-sm">
      <button
        v-for="option in PERIOD_OPTIONS"
        :key="option.key"
        type="button"
        :aria-pressed="pressed(option.key)"
        :class="[
          'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-gutter-xs rounded-full px-gutter-md py-1.5 font-label text-label-md font-semibold whitespace-nowrap',
          'transition-colors duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          pressed(option.key) ? 'bg-primary text-on-primary' : 'border border-outline bg-surface text-on-surface hover:bg-accent',
        ]"
        :aria-label="isLocked(option.key) ? `${option.label}, disponible en el Plan Emprendedor` : undefined"
        :data-period="option.key"
        @click="choose(option.key)"
      >
        <Lock v-if="isLocked(option.key)" class="size-4 shrink-0" aria-hidden="true" />
        {{ option.label }}
      </button>
    </div>

    <form
      v-if="customOpen"
      class="flex flex-col gap-gutter-md sm:flex-row sm:items-start"
      aria-label="Período personalizado"
      novalidate
      @submit.prevent="apply"
    >
      <InputField v-model="from" type="date" label="Desde" :max="today" :error="errors.from" required class="sm:w-48" />
      <InputField v-model="to" type="date" label="Hasta" :max="today" :error="errors.to" required class="sm:w-48" />
      <AppButton type="submit" variant="secondary" class="sm:mt-7">Aplicar</AppButton>
    </form>
  </div>
</template>
