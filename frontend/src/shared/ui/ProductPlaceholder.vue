<script setup lang="ts">
// Reemplazo de la foto de un producto que todavía no tiene una (5A-2): degradado de marca con la inicial del nombre.
// El tamaño lo pone quien lo usa (clases de alto/ancho). `compact` es la miniatura decorativa de una fila:
// letra más chica y sin el texto "Sin foto" (como la foto con alt vacío a la que reemplaza).
import { computed } from 'vue'

const props = withDefaults(defineProps<{ name: string; compact?: boolean }>(), { compact: false })

const initial = computed(() => props.name.trim().charAt(0).toLocaleUpperCase('es-CL') || '?')
</script>

<template>
  <div
    class="flex items-center justify-center bg-linear-to-br from-accent to-primary-container text-on-accent select-none"
  >
    <span aria-hidden="true" :class="['font-headline font-bold', compact ? 'text-title-md' : 'text-subtitulo']">
      {{ initial }}
    </span>
    <span v-if="!compact" class="sr-only">Sin foto</span>
  </div>
</template>
