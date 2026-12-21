<script setup lang="ts">
import { computed } from 'vue'
import { advancedPlanOf, priceLabel, usePlans } from '@/features/plans'
import { AppButton, AppDialog } from '@/shared/ui'

/**
 * "Mejorar plan" (decisión 3 de 2A-2): informa que el pago llega muy pronto (4B-1), con el precio de
 * `GET /plans` (decisión 5 de 4A-1).
 */
const open = defineModel<boolean>('open', { default: false })
const plans = usePlans()
const advanced = computed(() => advancedPlanOf(plans.data.value))
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="Más productos, muy pronto"
    description="Pronto podrás cambiar a un plan con más productos. Mientras tanto, puedes ocultar o eliminar los que ya no vendes."
  >
    <p v-if="advanced" class="font-body text-body-md text-on-surface" data-plan-price>
      El {{ advanced.name }} no tiene límite de productos y cuesta {{ priceLabel(advanced) }}.
    </p>
    <template #actions>
      <AppButton variant="secondary" @click="open = false">Entendido</AppButton>
    </template>
  </AppDialog>
</template>
