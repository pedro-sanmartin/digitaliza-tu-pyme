<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { AppButton } from '@/shared/ui'
import type { SaveMode } from '../composables/useStepForm'

/**
 * Botones de cada paso (mockup P2): "Continuar" envía el formulario; "Guardar y continuar después"
 * guarda sin avanzar y vuelve al dashboard. Mientras uno guarda, los dos quedan bloqueados.
 */
withDefaults(
  defineProps<{
    submitting: SaveMode | null
    continueLabel?: string
    /** Otro botón del paso está guardando (p. ej. "Omitir por ahora"). */
    disabled?: boolean
  }>(),
  { continueLabel: 'Continuar', disabled: false },
)

const emit = defineEmits<{ later: [] }>()
</script>

<template>
  <div class="flex flex-col gap-gutter-sm">
    <AppButton
      type="submit"
      size="lg"
      block
      :icon="ArrowRight"
      icon-position="right"
      :loading="submitting === 'continue'"
      :disabled="disabled || submitting === 'later'"
    >
      {{ continueLabel }}
    </AppButton>
    <AppButton
      variant="ghost"
      block
      :loading="submitting === 'later'"
      :disabled="disabled || submitting === 'continue'"
      @click="emit('later')"
    >
      Guardar y continuar después
    </AppButton>
  </div>
</template>
