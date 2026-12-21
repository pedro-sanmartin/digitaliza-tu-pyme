<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { advancedPlanOf, planFeatures, priceLabel, usePlans } from '@/features/plans'
import { AppButton, AppDialog } from '@/shared/ui'

/**
 * "Conocer el plan" (decisión 3 de 3C-2): solo informa; el pago llega en 4B-1. El precio y los
 * beneficios vienen de `GET /plans` (decisión 5 de 4A-1).
 */
const open = defineModel<boolean>('open', { default: false })
const plans = usePlans()
const advanced = computed(() => advancedPlanOf(plans.data.value))
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="El Plan Emprendedor llega muy pronto"
    description="Muy pronto podrás cambiarte al Plan Emprendedor desde la app. Incluye:"
  >
    <ul v-if="advanced" class="flex flex-col gap-gutter-sm">
      <li
        v-for="feature in planFeatures(advanced)"
        :key="feature"
        class="flex items-start gap-gutter-sm font-body text-body-md text-on-surface"
      >
        <Check class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        {{ feature }}
      </li>
    </ul>
    <p v-if="advanced" class="font-label text-label-lg text-on-surface" data-plan-price>{{ priceLabel(advanced) }}</p>
    <template #actions>
      <AppButton variant="secondary" @click="open = false">Entendido</AppButton>
    </template>
  </AppDialog>
</template>
