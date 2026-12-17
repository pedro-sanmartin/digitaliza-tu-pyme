<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { isNavItemActive } from './nav-active'
import type { NavItem } from './types'

withDefaults(
  defineProps<{
    items: NavItem[]
    ariaLabel?: string
  }>(),
  { ariaLabel: 'Navegación principal' },
)

const route = useRoute()
</script>

<template>
  <!-- Solo en móvil y tablet chica (< md). La posición (fija abajo) la define el layout (0D-1). -->
  <nav :aria-label="ariaLabel" class="w-full border-t border-outline-variant bg-surface shadow-sm md:hidden">
    <ul class="grid auto-cols-fr grid-flow-col px-gutter-sm">
      <li v-for="item in items" :key="item.label">
        <RouterLink v-slot="{ href, navigate, isExactActive }" :to="item.to" custom>
          <a
            :href="href"
            :aria-current="isNavItemActive(item, route, isExactActive) ? 'page' : undefined"
            class="group flex min-h-14 flex-col items-center justify-center gap-0.5 py-gutter-sm font-label text-label-sm text-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary"
            @click="navigate"
          >
            <span
              class="inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-state-change ease-state-change group-aria-[current=page]:bg-accent"
            >
              <component :is="item.icon" class="size-5" aria-hidden="true" />
            </span>
            <span>{{ item.label }}</span>
          </a>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
