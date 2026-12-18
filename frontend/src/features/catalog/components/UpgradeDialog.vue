<script setup lang="ts">
import { AppButton, AppDialog } from '@/shared/ui'

/** "Mejorar plan" (decisión 3 de 2A-2): los planes pagados llegan en 4A-1. */
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="Más productos, muy pronto"
    description="Pronto podrás cambiar a un plan con más productos. Mientras tanto, puedes ocultar o eliminar los que ya no vendes."
  >
    <template #actions>
      <AppButton variant="secondary" @click="open = false">Entendido</AppButton>
    </template>
  </AppDialog>
</template>
