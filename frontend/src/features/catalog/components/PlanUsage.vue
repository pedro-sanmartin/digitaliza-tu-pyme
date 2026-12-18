<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight } from '@lucide/vue'
import { formatNumber } from '@/shared/lib/format'
import type { ProductList } from '../api/catalog.api'

/** "N de 100 productos usados" (mockup P4; RB-01). Sin límite, solo la cantidad. */
const props = defineProps<{ usage: ProductList['usage'] }>()
defineEmits<{ upgrade: [] }>()

const atLimit = computed(() => props.usage.limit !== null && props.usage.used >= props.usage.limit)
const percent = computed(() =>
  props.usage.limit ? Math.min(100, Math.round((props.usage.used / props.usage.limit) * 100)) : 0,
)
const label = computed(() => {
  const { used, limit } = props.usage
  if (limit === null) return used === 1 ? '1 producto' : `${formatNumber(used)} productos`
  return `${formatNumber(used)} de ${formatNumber(limit)} productos usados`
})
</script>

<template>
  <section
    aria-label="Uso del plan"
    class="flex flex-col justify-between gap-gutter-md rounded-lg bg-accent px-gutter-md py-gutter-md shadow-sm sm:flex-row sm:items-center"
  >
    <div class="flex flex-1 flex-col gap-gutter-xs">
      <p class="font-label text-label-md font-semibold text-on-accent tabular-nums">{{ label }}</p>
      <div
        v-if="usage.limit !== null"
        class="h-1.5 w-full overflow-hidden rounded-full bg-surface"
        role="progressbar"
        aria-label="Uso del catálogo"
        :aria-valuenow="usage.used"
        aria-valuemin="0"
        :aria-valuemax="usage.limit"
      >
        <div :class="['h-full rounded-full', atLimit ? 'bg-error' : 'bg-secondary']" :style="{ width: `${percent}%` }"></div>
      </div>
      <p v-if="atLimit" id="plan-limit-reached" class="font-body text-body-sm text-on-accent">
        Llegaste al límite de tu {{ usage.planName }}: no puedes agregar más productos por ahora.
      </p>
    </div>
    <button
      v-if="usage.limit !== null"
      type="button"
      class="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 self-start rounded-sm font-label text-label-md font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary sm:self-center"
      @click="$emit('upgrade')"
    >
      Mejorar plan
      <ArrowRight class="size-4" aria-hidden="true" />
    </button>
  </section>
</template>
