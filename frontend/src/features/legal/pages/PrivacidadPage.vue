<script setup lang="ts">
import { PRIVACIDAD } from '../content/privacidad'
import LegalPage from './LegalPage.vue'

// Ruta /privacidad: el texto (D-27) viaja en su propio chunk, fuera de la carga inicial (spec 5B-1).
</script>

<template>
  <LegalPage :doc="PRIVACIDAD" />
</template>
