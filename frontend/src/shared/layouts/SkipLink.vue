<script setup lang="ts">
/** "Saltar al contenido" (WCAG 2.4.1): primer elemento enfocable; visible solo al recibir foco. */
function focusMain(): void {
  document.getElementById('contenido')?.focus()
}
</script>

<template>
  <!-- Se maneja con JS para no cambiar el hash de la URL (el router lo trataría como navegación). -->
  <a
    href="#contenido"
    class="sr-only z-50 rounded-md bg-primary px-gutter-md py-gutter-sm font-label text-label-lg text-on-primary shadow-md focus:not-sr-only focus:fixed focus:top-gutter-sm focus:left-gutter-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    @click.prevent="focusMain"
  >
    Saltar al contenido
  </a>
</template>
