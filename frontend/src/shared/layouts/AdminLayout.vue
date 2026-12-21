<script setup lang="ts">
import { LogOut } from '@lucide/vue'
import { AppButton, AppLogo } from '@/shared/ui'
import SkipLink from './SkipLink.vue'

/**
 * Shell del equipo de la plataforma (spec 4D-1, alcance 9): la marca, el título de la pantalla y "Cerrar sesión".
 * Sin navegación: por ahora solo existe la bandeja de soporte.
 */
defineProps<{ title?: string; loggingOut?: boolean }>()
defineEmits<{ logout: [] }>()
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface-container">
    <SkipLink />
    <header class="border-b border-outline-variant bg-surface">
      <div class="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-gutter-md px-page-margin py-gutter-sm md:px-gutter-xl">
        <div class="flex min-w-0 items-center gap-gutter-md">
          <AppLogo />
          <span class="hidden font-label text-label-md text-on-surface-variant sm:inline">Equipo de la plataforma</span>
        </div>
        <AppButton variant="ghost" :icon="LogOut" :loading="loggingOut" @click="$emit('logout')">Cerrar sesión</AppButton>
      </div>
    </header>
    <main id="contenido" tabindex="-1" class="flex-1">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-gutter-lg px-page-margin py-gutter-lg md:px-gutter-xl md:py-gutter-xl">
        <h1 v-if="title" class="font-headline text-headline-md text-on-surface">{{ title }}</h1>
        <slot />
      </div>
    </main>
  </div>
</template>
