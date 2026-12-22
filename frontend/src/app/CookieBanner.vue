<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Cookie } from '@lucide/vue'
import { AppButton } from '@/shared/ui'
import { consent as defaultConsent, type Consent } from './consent'

/**
 * Banner de cookies (spec 5B-1): solo existe con GA4 configurado. No es modal ni bloquea la página; al reabrirlo
 * desde "Preferencias de cookies" recibe el foco para que el teclado llegue directo a la elección.
 */
const props = withDefaults(defineProps<{ consent?: Consent }>(), { consent: () => defaultConsent })

const region = useTemplateRef<HTMLElement>('region')

watch(
  () => props.consent.bannerOpen.value,
  async (open, wasOpen) => {
    if (open && wasOpen === false) {
      await nextTick()
      region.value?.focus()
    }
  },
)
</script>

<template>
  <section
    v-if="consent.enabled && consent.bannerOpen.value"
    ref="region"
    tabindex="-1"
    aria-labelledby="cookies-title"
    data-cookie-banner
    class="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant bg-surface shadow-md focus-visible:outline-2 focus-visible:outline-primary print:hidden"
  >
    <div class="mx-auto flex w-full max-w-6xl flex-col gap-gutter-md px-page-margin py-gutter-md md:flex-row md:items-center md:justify-between md:px-gutter-xl">
      <div class="flex items-start gap-gutter-sm">
        <Cookie class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div class="flex flex-col gap-gutter-xs">
          <h2 id="cookies-title" class="font-headline text-title-md text-on-surface">¿Aceptas cookies de analítica?</h2>
          <p class="font-body text-body-md text-on-surface-variant">
            Usamos Google Analytics para saber qué partes de DigitalizaTuPyme se usan y mejorarlas. No se activa hasta
            que aceptes y puedes cambiar tu elección cuando quieras.
            <RouterLink
              to="/privacidad"
              class="font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              Política de privacidad
            </RouterLink>
          </p>
        </div>
      </div>
      <div class="flex shrink-0 flex-wrap gap-gutter-sm">
        <AppButton variant="secondary" @click="consent.reject()">Rechazar</AppButton>
        <!-- Mismo peso visual para las dos opciones: aceptar no se destaca sobre rechazar. -->
        <AppButton variant="secondary" @click="consent.accept()">Aceptar</AppButton>
      </div>
    </div>
  </section>
</template>
