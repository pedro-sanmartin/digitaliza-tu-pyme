<script setup lang="ts">
import { TERMINOS } from '../content/terminos'
import LegalPage from './LegalPage.vue'

// Ruta /terminos: el texto (D-27) viaja en su propio chunk, fuera de la carga inicial (spec 5B-1).
</script>

<template>
  <LegalPage :doc="TERMINOS" />
</template>
