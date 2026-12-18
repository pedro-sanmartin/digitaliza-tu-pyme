<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { CircleAlert } from '@lucide/vue'

/** Aviso general de un paso (409, red, 5xx): se anuncia y recibe el foco si no hay un campo con error. */
defineProps<{ message: string }>()

const box = useTemplateRef<HTMLElement>('box')
defineExpose({ focus: () => box.value?.focus() })
</script>

<template>
  <div
    ref="box"
    role="alert"
    tabindex="-1"
    class="flex items-start gap-gutter-sm rounded-md border border-error bg-surface p-gutter-md font-body text-body-sm text-error focus-visible:outline-2 focus-visible:outline-error"
  >
    <CircleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
    <span>{{ message }}</span>
  </div>
</template>
