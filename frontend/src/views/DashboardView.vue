<script setup lang="ts">
import { ChartColumn } from '@lucide/vue'
import { SetupProgressCard, StoreReadyCard } from '@/features/onboarding'
import { useMyStore } from '@/features/store'
import { AppButton, ErrorState, SkeletonBlock } from '@/shared/ui'
import { useSessionStore } from '@/stores/session'

// Placeholder hasta 2C-1. En Inicio el header muestra la marca, así que el saludo es el h1 (spec 0D-1).
// Reportes se abre desde aquí en móvil (decisión 2.a); el enlace es provisional hasta los accesos rápidos.
// Spec 1B-2: tarjeta del onboarding a medias o, al terminarlo, el enlace de la vitrina para compartir.
const session = useSessionStore()
const { data: store, isPending, isError, isFetching, refetch } = useMyStore()
</script>

<template>
  <div class="flex flex-col items-start gap-gutter-md">
    <h1 class="font-headline text-headline-md text-on-surface">Hola, {{ session.user?.name }}</h1>
    <div class="w-full max-w-2xl">
      <SkeletonBlock v-if="isPending" shape="block" label="Cargando tu tienda" />
      <ErrorState
        v-else-if="isError && store === undefined"
        title="No pudimos cargar tu tienda"
        :retrying="isFetching"
        @retry="refetch()"
      />
      <template v-else-if="store">
        <StoreReadyCard v-if="store.onboardingStatus === 'completo'" :store="store" />
        <SetupProgressCard v-else :step="store.onboardingStep ?? 1" />
      </template>
    </div>
    <p class="font-body text-body-md text-on-surface-variant">Placeholder - Contenido pendiente</p>
    <AppButton variant="secondary" :icon="ChartColumn" :to="{ name: 'reportes' }">Ver reportes</AppButton>
  </div>
</template>
