<script setup lang="ts">
type CardVariant = 'elevated' | 'outlined' | 'interactive'
type CardPadding = 'none' | 'sm' | 'md' | 'lg'

withDefaults(
  defineProps<{
    variant?: CardVariant
    padding?: CardPadding
    /** Etiqueta HTML del contenedor (article para contenido independiente). */
    as?: 'div' | 'article' | 'section'
  }>(),
  { variant: 'elevated', padding: 'md', as: 'div' },
)

const variantClasses: Record<CardVariant, string> = {
  elevated: 'bg-surface border border-outline-variant shadow-sm',
  outlined: 'bg-surface border border-outline-variant',
  interactive:
    'bg-surface border border-outline-variant shadow-sm transition-shadow duration-state-change ease-state-change hover:shadow-md focus-within:shadow-md',
}

const paddingClasses: Record<CardPadding, string> = {
  none: '',
  sm: 'p-gutter-md',
  md: 'p-gutter-md md:p-gutter-lg',
  lg: 'p-gutter-lg md:p-gutter-xl',
}
</script>

<template>
  <component
    :is="as"
    :class="['flex flex-col gap-gutter-md rounded-lg', variantClasses[variant], paddingClasses[padding]]"
  >
    <header v-if="$slots.header" class="flex items-center justify-between gap-gutter-sm">
      <slot name="header" />
    </header>
    <slot />
    <footer v-if="$slots.footer" class="flex flex-wrap items-center gap-gutter-sm">
      <slot name="footer" />
    </footer>
  </component>
</template>
