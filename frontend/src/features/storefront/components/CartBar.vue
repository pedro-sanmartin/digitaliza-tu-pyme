<script setup lang="ts">
import { ShoppingBag } from '@lucide/vue'
import { AppButton } from '@/shared/ui'
import { cartBarLabel } from '../lib/storefront'

/** Barra fija "Ver pedido (N) · $total" (spec 3B-2, decisión 1): abre el pedido. */
defineProps<{ units: number; totalClp: number }>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <div class="fixed inset-x-0 bottom-[var(--cookie-banner-h,0px)] z-20 border-t border-outline-variant bg-surface/95 shadow-lg backdrop-blur-sm">
    <div class="mx-auto w-full max-w-6xl px-page-margin py-gutter-sm md:px-gutter-xl">
      <AppButton size="lg" block :icon="ShoppingBag" @click="emit('open')">{{ cartBarLabel(units, totalClp) }}</AppButton>
    </div>
  </div>
</template>
