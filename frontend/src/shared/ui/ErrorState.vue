<script setup lang="ts">
import { CircleAlert, RotateCw } from '@lucide/vue'
import AppButton from './AppButton.vue'

withDefaults(
  defineProps<{
    title?: string
    message?: string
    retryLabel?: string
    /** Muestra el botón en estado cargando mientras se reintenta. */
    retrying?: boolean
  }>(),
  {
    title: 'No pudimos cargar la información',
    message: 'Revisa tu conexión e inténtalo de nuevo.',
    retryLabel: 'Reintentar',
    retrying: false,
  },
)

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div role="alert" class="flex flex-col items-center gap-gutter-md px-gutter-md py-section-sm text-center">
    <span class="inline-flex size-14 items-center justify-center rounded-full bg-surface text-error border border-error">
      <CircleAlert class="size-7" aria-hidden="true" />
    </span>
    <div class="flex max-w-md flex-col gap-gutter-xs">
      <h3 class="font-headline text-title-lg text-on-surface">{{ title }}</h3>
      <p class="font-body text-body-md text-on-surface-variant">{{ message }}</p>
    </div>
    <AppButton variant="secondary" :icon="RotateCw" :loading="retrying" @click="emit('retry')">
      {{ retryLabel }}
    </AppButton>
  </div>
</template>
