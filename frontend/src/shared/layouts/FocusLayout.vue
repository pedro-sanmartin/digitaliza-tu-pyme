<script setup lang="ts">
import { AppLogo } from '@/shared/ui'
import SkipLink from './SkipLink.vue'

/** Layout de enfoque (decisión 5.a de 0D-1): solo la marca, sin navegación (onboarding). */
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-surface-container">
    <SkipLink />
    <header class="border-b border-outline-variant bg-surface">
      <div class="mx-auto flex min-h-16 w-full max-w-2xl items-center px-page-margin py-gutter-sm">
        <AppLogo />
      </div>
    </header>
    <main id="contenido" tabindex="-1" class="flex-1">
      <div class="mx-auto w-full max-w-2xl px-page-margin py-gutter-lg md:py-gutter-xl">
        <slot />
      </div>
    </main>
  </div>
</template>
