<script setup lang="ts">
/** Estado "cargando" de la lista (spec 2A-2, alcance 3): tarjetas simuladas. */
</script>

<template>
  <div role="status" class="grid grid-cols-2 gap-gutter-md md:grid-cols-3 md:gap-gutter-lg">
    <span class="sr-only">Cargando productos…</span>
    <div
      v-for="item in 6"
      :key="item"
      class="flex flex-col gap-gutter-sm rounded-lg border border-outline-variant bg-surface p-gutter-sm md:p-gutter-md"
      aria-hidden="true"
    >
      <div class="h-28 animate-pulse rounded-md bg-surface-container-high md:h-36"></div>
      <div class="h-5 w-4/5 animate-pulse rounded-sm bg-surface-container-high"></div>
      <div class="h-4 w-2/5 animate-pulse rounded-sm bg-surface-container-high"></div>
    </div>
  </div>
</template>
