<script setup lang="ts">
/**
 * Logotipo de la landing (bolsa con flecha de crecimiento + "DigitalizaTuPyme").
 * Es un logotipo (WCAG 1.4.3 exime su contraste): se expone como una imagen con nombre accesible.
 */
withDefaults(defineProps<{ size?: 'md' | 'lg' }>(), { size: 'md' })
</script>

<template>
  <span role="img" aria-label="DigitalizaTuPyme" class="inline-flex items-center gap-gutter-sm">
    <svg
      :class="[size === 'lg' ? 'size-10' : 'size-8', 'shrink-0 text-primary']"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M7 10.5H25L26.5 26C26.5 27.1046 25.6046 28 24.5 28H7.5C6.39543 28 5.5 27.1046 5.5 26L7 10.5Z"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linejoin="round"
      />
      <path
        d="M11.5 10.5V8.5C11.5 6.01472 13.5147 4 16 4C18.4853 4 20.5 6.01472 20.5 8.5V10.5"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
      />
      <path
        d="M16 23V15M16 15L12.5 18.5M16 15L19.5 18.5"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span
      aria-hidden="true"
      :class="[size === 'lg' ? 'text-headline-md' : 'text-title-lg', 'font-headline font-bold tracking-tight']"
    ><span class="text-primary">Digitaliza</span><span class="text-secondary">TuPyme</span></span>
  </span>
</template>
