<script setup lang="ts">
import { AppButton } from '@/shared/ui'
// La landing real llega en 1A-1; por ahora solo el acceso al login (spec 0C-2, alcance 10).
</script>

<template>
  <div class="min-h-screen bg-surface-container p-8">
    <h1 class="text-3xl font-bold text-primary">LandingView</h1>
    <p class="mt-2 text-on-surface-variant">Placeholder - Contenido pendiente</p>
    <AppButton class="mt-6" variant="secondary" to="/login">Iniciar sesión</AppButton>
  </div>
</template>
