<script setup lang="ts">
import { ChartColumn } from '@lucide/vue'
import { AppButton } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'

// Placeholder hasta 2C-1. En Inicio el header muestra la marca, así que el saludo es el h1 (spec 0D-1).
// Reportes se abre desde aquí en móvil (decisión 2.a); el enlace es provisional hasta los accesos rápidos.
const session = useSessionStore()
</script>

<template>
  <div class="flex flex-col items-start gap-gutter-md">
    <h1 class="font-headline text-headline-md text-on-surface">Hola, {{ session.user?.name }}</h1>
    <p class="font-body text-body-md text-on-surface-variant">Placeholder - Contenido pendiente</p>
    <AppButton variant="secondary" :icon="ChartColumn" :to="{ name: 'reportes' }">Ver reportes</AppButton>
  </div>
</template>
