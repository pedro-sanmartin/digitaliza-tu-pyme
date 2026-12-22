<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { AppButton, AppLogo } from '@/shared/ui'
import PublicFooter from './PublicFooter.vue'
import SkipLink from './SkipLink.vue'
import type { PublicFooterLinks } from './types'

/**
 * Shell público (spec 0D-1, alcance 5): landing, páginas legales y 404. Con sesión ofrece volver a la
 * tienda. `fullWidth` deja que la página arme sus secciones a todo el ancho (landing, spec 1A-1).
 */
withDefaults(
  defineProps<{
    authenticated: boolean
    appTo: RouteLocationRaw
    footerLinks?: PublicFooterLinks
    fullWidth?: boolean
    /** Spec 5B-1: muestra "Preferencias de cookies" en el footer (solo con GA4 configurado). */
    cookiePreferences?: boolean
  }>(),
  { footerLinks: () => ({}), fullWidth: false, cookiePreferences: false },
)
defineEmits<{ 'cookie-preferences': [] }>()
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface-container">
    <SkipLink />
    <header class="border-b border-outline-variant bg-surface">
      <div class="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-gutter-md px-page-margin py-gutter-sm md:px-gutter-xl">
        <RouterLink
          to="/"
          class="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <AppLogo />
        </RouterLink>
        <!-- Como el header de la landing del mockup: enlace discreto desde sm; en móvil no cabe junto al logo
             y el acceso queda en la página ("¿Ya tienes cuenta? Inicia sesión"). -->
        <div class="hidden shrink-0 sm:block">
          <AppButton v-if="authenticated" variant="ghost" :to="appTo">Ir a mi tienda</AppButton>
          <AppButton v-else variant="ghost" to="/login">Iniciar sesión</AppButton>
        </div>
      </div>
    </header>
    <main id="contenido" tabindex="-1" class="flex-1">
      <slot v-if="fullWidth" />
      <div v-else class="mx-auto w-full max-w-6xl px-page-margin py-gutter-lg md:px-gutter-xl md:py-gutter-xl">
        <slot />
      </div>
    </main>
    <PublicFooter :links="footerLinks" :cookie-preferences="cookiePreferences" @cookie-preferences="$emit('cookie-preferences')" />
  </div>
</template>
