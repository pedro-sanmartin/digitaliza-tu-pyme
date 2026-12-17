<script setup lang="ts">
import { Inbox } from '@lucide/vue'
import type { IconComponent } from './types'

withDefaults(
  defineProps<{
    title: string
    description?: string
    icon?: IconComponent
    /** Nivel del título: h1 cuando el estado vacío es toda la pantalla (p. ej. la 404). */
    titleTag?: 'h1' | 'h2' | 'h3'
  }>(),
  { description: undefined, icon: undefined, titleTag: 'h3' },
)
</script>

<template>
  <div class="flex flex-col items-center gap-gutter-md px-gutter-md py-section-sm text-center">
    <span class="inline-flex size-14 items-center justify-center rounded-full bg-accent text-on-accent">
      <component :is="icon ?? Inbox" class="size-7" aria-hidden="true" />
    </span>
    <div class="flex max-w-md flex-col gap-gutter-xs">
      <component :is="titleTag" class="font-headline text-title-lg text-on-surface">{{ title }}</component>
      <p v-if="description" class="font-body text-body-md text-on-surface-variant">{{ description }}</p>
    </div>
    <div v-if="$slots.action" class="flex flex-wrap justify-center gap-gutter-sm">
      <slot name="action" />
    </div>
  </div>
</template>
