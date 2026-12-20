<script setup lang="ts">
import { Download, Lock, MessageCircle, Printer } from '@lucide/vue'
import { AppButton } from '@/shared/ui'

/**
 * Exportar, imprimir y compartir (decisión 4). "Descargar Excel (CSV)" es del Plan Emprendedor: en el
 * plan gratuito lleva candado y pide el aviso del plan. Imprimir y compartir son para todos.
 */
defineProps<{
  advanced: boolean
  exporting: boolean
  /** Enlace de WhatsApp con el resumen, o `null` mientras no hay datos. */
  shareHref: string | null
}>()

const emit = defineEmits<{ download: []; locked: []; print: [] }>()
</script>

<template>
  <div role="group" aria-label="Exportar y compartir" class="flex flex-wrap gap-gutter-sm print:hidden">
    <AppButton v-if="advanced" variant="secondary" :icon="Download" :disabled="exporting" @click="emit('download')">
      Descargar Excel (CSV)
    </AppButton>
    <AppButton
      v-else
      variant="secondary"
      :icon="Lock"
      aria-label="Descargar Excel (CSV), disponible en el Plan Emprendedor"
      @click="emit('locked')"
    >
      Descargar Excel (CSV)
    </AppButton>
    <AppButton variant="secondary" :icon="Printer" @click="emit('print')">Imprimir o guardar PDF</AppButton>
    <AppButton v-if="shareHref" variant="secondary" :icon="MessageCircle" :href="shareHref">Compartir resumen</AppButton>
  </div>
</template>
