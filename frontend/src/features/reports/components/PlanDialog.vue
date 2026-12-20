<script setup lang="ts">
import { Check } from '@lucide/vue'
import { AppButton, AppDialog } from '@/shared/ui'

/** "Conocer el plan" (decisión 3): solo informa; el cambio de plan llega en el Sprint 4 (4A-1). */
const open = defineModel<boolean>('open', { default: false })

const FEATURES = [
  'Reportes de 30 días, del mes o de las fechas que elijas (hasta 1 año)',
  'Comparación con el período anterior',
  'Ventas por canal: tienda física, vitrina web y WhatsApp',
  'Descarga de tus ventas en Excel',
] as const
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="El Plan Emprendedor llega muy pronto"
    description="Muy pronto podrás cambiarte al Plan Emprendedor desde la app. Incluye:"
  >
    <ul class="flex flex-col gap-gutter-sm">
      <li v-for="feature in FEATURES" :key="feature" class="flex items-start gap-gutter-sm font-body text-body-md text-on-surface">
        <Check class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        {{ feature }}
      </li>
    </ul>
    <template #actions>
      <AppButton variant="secondary" @click="open = false">Entendido</AppButton>
    </template>
  </AppDialog>
</template>
