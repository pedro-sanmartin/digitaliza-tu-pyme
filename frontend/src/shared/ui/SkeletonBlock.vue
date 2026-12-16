<script setup lang="ts">
withDefaults(
  defineProps<{
    /** Cantidad de líneas de texto simuladas (la última más corta). */
    lines?: number
    /** text = líneas · block = un bloque (tamaño por clase) · circle = avatar o icono. */
    shape?: 'text' | 'block' | 'circle'
    /** Texto para lectores de pantalla. */
    label?: string
  }>(),
  { lines: 3, shape: 'text', label: 'Cargando…' },
)
</script>

<template>
  <div role="status" :class="['flex flex-col gap-gutter-sm', shape === 'circle' ? 'shrink-0' : 'w-full']">
    <span class="sr-only">{{ label }}</span>
    <template v-if="shape === 'text'">
      <div
        v-for="line in lines"
        :key="line"
        :class="[
          'h-4 animate-pulse rounded-sm bg-surface-container-high',
          line === lines && lines > 1 ? 'w-3/5' : 'w-full',
        ]"
        aria-hidden="true"
      />
    </template>
    <div v-else-if="shape === 'circle'" class="size-11 animate-pulse rounded-full bg-surface-container-high" aria-hidden="true" />
    <div v-else class="h-24 w-full animate-pulse rounded-lg bg-surface-container-high" aria-hidden="true" />
  </div>
</template>
