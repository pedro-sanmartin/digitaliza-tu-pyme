<script setup lang="ts">
import type { IconComponent } from './types'

type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'
type BadgeSize = 'sm' | 'md'

withDefaults(
  defineProps<{
    tone?: BadgeTone
    size?: BadgeSize
    icon?: IconComponent
  }>(),
  { tone: 'neutral', size: 'md', icon: undefined },
)

/*
 * Solo tokens. "warning" usa error con borde (más suave que danger) porque el design system
 * no define un tono de advertencia (ver propuesta D-26 en la spec 0A-1).
 */
const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-surface-container-high text-on-surface-variant',
  info: 'bg-accent text-on-accent',
  success: 'bg-secondary-container text-on-secondary-container',
  warning: 'bg-surface text-error border border-error',
  danger: 'bg-error text-on-error',
}

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'min-w-5 h-5 px-gutter-xs text-label-sm',
  md: 'px-gutter-sm py-0.5 text-label-md',
}
</script>

<template>
  <span
    :class="[
      'inline-flex items-center justify-center gap-gutter-xs rounded-full font-label font-semibold tabular-nums',
      toneClasses[tone],
      sizeClasses[size],
    ]"
  >
    <component :is="icon" v-if="icon" class="size-3.5 shrink-0" aria-hidden="true" />
    <slot />
  </span>
</template>
