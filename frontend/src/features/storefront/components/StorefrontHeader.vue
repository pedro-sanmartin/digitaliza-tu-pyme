<script setup lang="ts">
import { computed } from 'vue'
import type { PublicStore } from '../api/storefront.api'
import { headerTheme, storeInitial } from '../lib/storefront'

/**
 * Cabecera de la vitrina (spec 3B-2, decisión 3): el color primario de la tienda es un dato y se aplica
 * como variable CSS; el texto (claro u oscuro) se elige para que el contraste sea al menos 4,5:1.
 */
const props = defineProps<{ store: PublicStore }>()

const theme = computed(() => headerTheme(props.store.primaryColor))
const style = computed(() => (theme.value.background ? { '--store-color': theme.value.background } : undefined))
</script>

<template>
  <div
    :class="[theme.background ? 'bg-[var(--store-color)]' : 'bg-primary', theme.textClass]"
    :style="style"
    data-storefront-header
  >
    <div class="mx-auto flex w-full max-w-6xl items-center gap-gutter-md px-page-margin py-gutter-lg md:px-gutter-xl md:py-gutter-xl">
      <img
        v-if="store.logoUrl"
        :src="store.logoUrl"
        alt=""
        class="size-16 shrink-0 rounded-full border-2 border-surface bg-surface object-cover md:size-20"
      />
      <span
        v-else
        class="inline-flex size-16 shrink-0 items-center justify-center rounded-full bg-surface font-headline text-headline-md text-primary md:size-20"
        aria-hidden="true"
      >
        {{ storeInitial(store.name) }}
      </span>
      <div class="flex min-w-0 flex-col gap-gutter-xs">
        <h1 class="font-headline text-headline-md break-words md:text-subtitulo-mobile">{{ store.name }}</h1>
        <p v-if="store.category" class="font-label text-label-lg">{{ store.category.label }}</p>
        <p v-if="store.description" class="max-w-3xl font-body text-body-md break-words">{{ store.description }}</p>
      </div>
    </div>
  </div>
</template>
