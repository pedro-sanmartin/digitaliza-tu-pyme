<script setup lang="ts">
import { computed } from 'vue'
import { advancedPlanOf, priceLabel, usePlans } from '@/features/plans'
import { AppButton, AppDialog } from '@/shared/ui'

/**
 * "Mejorar plan" (decisión 3 de 2A-2): el precio sale de `GET /plans` (decisión 5 de 4A-1) y "Ver mi plan"
 * lleva a "Mi plan", donde se paga con WebPay (decisión 5 de 4B-1).
 */
const open = defineModel<boolean>('open', { default: false })
const plans = usePlans()
const advanced = computed(() => advancedPlanOf(plans.data.value))
const MY_PLAN = { name: 'cuenta', hash: '#mi-plan' }
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="Más productos con el Plan Emprendedor"
    description="Contrátalo desde Mi plan y paga con WebPay. También puedes ocultar o eliminar los productos que ya no vendes."
  >
    <p v-if="advanced" class="font-body text-body-md text-on-surface" data-plan-price>
      El {{ advanced.name }} no tiene límite de productos y cuesta {{ priceLabel(advanced) }}.
    </p>
    <template #actions>
      <AppButton variant="secondary" @click="open = false">Ahora no</AppButton>
      <AppButton :to="MY_PLAN">Ver mi plan</AppButton>
    </template>
  </AppDialog>
</template>
