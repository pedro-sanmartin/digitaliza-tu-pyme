<script setup lang="ts">
import { ArrowRight, Store as StoreIcon } from '@lucide/vue'
import type { OnboardingStep } from '@/features/store'
import { AppButton, AppCard } from '@/shared/ui'

/** Dashboard con el onboarding a medias (spec 1B-2, decisión 2): recuerda el paso pendiente. */
defineProps<{ step: OnboardingStep }>()
</script>

<template>
  <AppCard as="section" aria-labelledby="setup-progress-title">
    <div class="flex items-start gap-gutter-md">
      <span class="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
        <StoreIcon class="size-6" aria-hidden="true" />
      </span>
      <div class="flex flex-col gap-gutter-xs">
        <h2 id="setup-progress-title" class="font-headline text-title-lg text-on-surface">
          Termina de configurar tu tienda (paso {{ step }} de 4)
        </h2>
        <p class="font-body text-body-md text-on-surface-variant">
          Te falta poco para compartir tu tienda. Lo que guardaste sigue aquí.
        </p>
      </div>
    </div>
    <template #footer>
      <AppButton :to="{ name: 'onboarding' }" :icon="ArrowRight" icon-position="right">Continuar configuración</AppButton>
    </template>
  </AppCard>
</template>
