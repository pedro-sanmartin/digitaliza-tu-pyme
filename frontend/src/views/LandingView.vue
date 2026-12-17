<script setup lang="ts">
import { RouterLink } from 'vue-router'
// La landing real llega en 1A-1. "¿Ya tienes cuenta? Inicia sesión" es el acceso al login del mockup
// bajo el registro; en móvil es el único, porque el header lo oculta (spec 0D-1).
</script>

<template>
  <div class="flex flex-col gap-gutter-sm">
    <h1 class="font-headline text-headline-md text-on-surface">LandingView</h1>
    <p class="font-body text-body-md text-on-surface-variant">Placeholder - Contenido pendiente</p>
    <p class="font-body text-body-md text-on-surface-variant">
      ¿Ya tienes cuenta?
      <RouterLink
        to="/login"
        class="font-label text-label-md text-primary underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-primary"
      >Inicia sesión</RouterLink>
    </p>
  </div>
</template>
