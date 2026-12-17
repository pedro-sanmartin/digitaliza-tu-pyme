<script setup lang="ts">
/**
 * Acciones de una pantalla en el header del shell de tienda (spec 0D-1, alcance 2), p. ej. buscar
 * o filtros. Uso: `<HeaderActions><AppButton …/></HeaderActions>` dentro de la vista.
 */
</script>

<template>
  <Teleport defer to="#header-actions">
    <slot />
  </Teleport>
</template>
