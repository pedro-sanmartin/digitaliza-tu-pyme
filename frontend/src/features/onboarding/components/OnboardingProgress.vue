<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import type { OnboardingStep } from '@/features/store'

/** "Paso N de 4" con barra de progreso y, desde el paso 2, "Atrás" (mockup P2; spec 1B-2, alcance 1). */
const props = defineProps<{ step: OnboardingStep; canGoBack: boolean }>()
const emit = defineEmits<{ back: [] }>()

const TOTAL = 4
</script>

<template>
  <div class="flex flex-col gap-gutter-sm">
    <div class="flex min-h-11 items-center gap-gutter-sm">
      <button
        v-if="canGoBack"
        type="button"
        class="-ml-gutter-sm inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-primary transition-colors duration-state-change ease-state-change hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
        aria-label="Volver al paso anterior"
        @click="emit('back')"
      >
        <ArrowLeft class="size-6" aria-hidden="true" />
      </button>
      <p id="onboarding-progress-label" class="font-label text-label-lg text-primary">
        Paso {{ props.step }} de {{ TOTAL }}
      </p>
    </div>
    <div
      role="progressbar"
      aria-labelledby="onboarding-progress-label"
      :aria-valuenow="props.step"
      aria-valuemin="1"
      :aria-valuemax="TOTAL"
      class="flex gap-gutter-xs"
    >
      <span
        v-for="n in TOTAL"
        :key="n"
        :class="['h-1.5 flex-1 rounded-full', n <= props.step ? 'bg-primary' : 'bg-outline-variant']"
      />
    </div>
  </div>
</template>
