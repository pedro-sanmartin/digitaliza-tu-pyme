<script setup lang="ts">
import { computed } from 'vue'
import { House, SearchX } from '@lucide/vue'
import { STORE_HOME } from '@/app/navigation'
import { AppButton, EmptyState } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'

// 404 propia (.cursorrules §4, spec 0D-1 alcance 6). Con sesión vuelve a la tienda; sin ella, al inicio.
const session = useSessionStore()
const homeTo = computed(() => (session.isAuthenticated ? STORE_HOME : '/'))
</script>

<template>
  <EmptyState
    :icon="SearchX"
    title-tag="h1"
    title="No encontramos esta página"
    description="Puede que el enlace esté incompleto o que la página ya no exista."
  >
    <template #action>
      <AppButton :icon="House" :to="homeTo">Volver al inicio</AppButton>
    </template>
  </EmptyState>
</template>
