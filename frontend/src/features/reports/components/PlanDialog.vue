<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { advancedPlanOf, planFeatures, priceLabel, usePlans } from '@/features/plans'
import { AppButton, AppDialog } from '@/shared/ui'

/**
 * "Conocer el plan" (decisión 3 de 3C-2): el precio y los beneficios vienen de `GET /plans` (decisión 5
 * de 4A-1) y "Ver mi plan" lleva a "Mi plan", donde se paga con WebPay (decisión 5 de 4B-1).
 */
const open = defineModel<boolean>('open', { default: false })
const plans = usePlans()
const advanced = computed(() => advancedPlanOf(plans.data.value))
const MY_PLAN = { name: 'cuenta', hash: '#mi-plan' }
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="Conoce el Plan Emprendedor"
    description="Contrátalo desde Mi plan y paga con WebPay. Incluye:"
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
      <AppButton variant="secondary" @click="open = false">Ahora no</AppButton>
      <AppButton :to="MY_PLAN">Ver mi plan</AppButton>
    </template>
  </AppDialog>
</template>
