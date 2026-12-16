<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { BottomNavItem } from './types'

withDefaults(
  defineProps<{
    items: BottomNavItem[]
    ariaLabel?: string
  }>(),
  { ariaLabel: 'Navegación principal' },
)
</script>

<template>
  <!-- Solo en móvil y tablet chica (< md). La posición (sticky/fixed) la define el layout (0D-1). -->
  <nav :aria-label="ariaLabel" class="w-full border-t border-outline-variant bg-surface shadow-sm md:hidden">
    <ul class="grid auto-cols-fr grid-flow-col px-gutter-sm">
      <li v-for="item in items" :key="item.label">
        <!-- RouterLink agrega aria-current="page" al ítem de la ruta actual -->
        <RouterLink
          :to="item.to"
          class="group flex min-h-14 flex-col items-center justify-center gap-0.5 py-gutter-sm font-label text-label-sm text-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          exact-active-class="font-semibold text-primary"
        >
          <span
            class="inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-state-change ease-state-change group-aria-[current=page]:bg-accent"
          >
            <component :is="item.icon" class="size-5" aria-hidden="true" />
          </span>
          <span>{{ item.label }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
