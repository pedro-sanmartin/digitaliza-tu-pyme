<script setup lang="ts">
import { Lock } from '@lucide/vue'
import { AppButton } from '@/shared/ui'

/** Lo avanzado en el plan gratuito (decisión 3, D-08): candado, qué ofrece y "Conocer el plan". */
defineProps<{ description: string }>()
const emit = defineEmits<{ discover: [] }>()
</script>

<template>
  <div class="flex flex-1 flex-col items-start gap-gutter-sm rounded-md bg-surface-container p-gutter-md" data-locked>
    <p class="inline-flex items-center gap-gutter-xs font-label text-label-md font-semibold text-on-surface">
      <Lock class="size-4 shrink-0" aria-hidden="true" />
      Disponible en el Plan Emprendedor
    </p>
    <p class="font-body text-body-sm text-on-surface-variant">{{ description }}</p>
    <AppButton variant="secondary" class="print:hidden" @click="emit('discover')">Conocer el plan</AppButton>
  </div>
</template>
