<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { LogOut } from '@lucide/vue'
import { authApi, useLogout } from '@/features/auth'
import { AppButton } from '@/shared/ui'

// Placeholder hasta 2C-1. Primera consulta con TanStack Query (GET /auth/me) y cierre de sesión
// (spec 0C-2, alcance 7); el header con la navegación llega en 0D-1.
const me = useQuery({ queryKey: ['auth', 'me'], queryFn: authApi.me })
const { logout, loggingOut } = useLogout()
</script>

<template>
  <div class="min-h-screen bg-surface-container p-8">
    <h1 class="text-3xl font-bold text-primary">DashboardView</h1>
    <p class="mt-2 text-on-surface-variant">Placeholder - Contenido pendiente</p>
    <p v-if="me.data.value" class="mt-4 font-body text-body-md text-on-surface">
      Hola, {{ me.data.value.user.name }}
    </p>
    <AppButton class="mt-6" variant="secondary" :icon="LogOut" :loading="loggingOut" @click="logout">
      Cerrar sesión
    </AppButton>
  </div>
</template>
