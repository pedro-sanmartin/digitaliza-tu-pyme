<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { AppButton, AppLogo } from '@/shared/ui'
import SkipLink from './SkipLink.vue'

/** Shell público (spec 0D-1, alcance 5): landing y 404. Con sesión ofrece volver a la tienda. */
defineProps<{
  authenticated: boolean
  appTo: RouteLocationRaw
}>()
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
      <div class="mx-auto w-full max-w-6xl px-page-margin py-gutter-lg md:px-gutter-xl md:py-gutter-xl">
        <slot />
      </div>
    </main>
  </div>
</template>
