<script setup lang="ts">
import { Warehouse } from '@lucide/vue'
import { AppButton } from '@/shared/ui'
// Placeholder hasta 2A-1. El h1 lo pone el header. Inventario se abre desde aquí en móvil
// (decisión 2.a de 0D-1); el enlace es provisional hasta que exista el catálogo real.
</script>

<template>
  <div class="flex flex-col items-start gap-gutter-md">
    <p class="font-body text-body-md text-on-surface-variant">Placeholder - Contenido pendiente</p>
    <AppButton variant="secondary" :icon="Warehouse" :to="{ name: 'inventario' }">Ver inventario</AppButton>
  </div>
</template>
