<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { isNavItemActive } from './nav-active'
import type { NavItem } from './types'

/**
 * Navegación de escritorio (decisión 1.a de 0D-1): lista vertical con ícono y texto.
 * `footerItems` va al final (p. ej. Mi cuenta). Solo desde md; en móvil se usa `BottomNav`.
 */
withDefaults(
  defineProps<{
    items: NavItem[]
    footerItems?: NavItem[]
    ariaLabel?: string
  }>(),
  { footerItems: () => [], ariaLabel: 'Navegación principal' },
)

const route = useRoute()
</script>

<template>
  <nav :aria-label="ariaLabel" class="hidden min-h-0 flex-1 flex-col justify-between gap-gutter-lg md:flex">
    <ul v-for="(group, index) in [items, footerItems]" :key="index" class="flex flex-col gap-gutter-xs">
      <li v-for="item in group" :key="item.label">
        <RouterLink v-slot="{ href, navigate, isExactActive }" :to="item.to" custom>
          <a
            :href="href"
            :aria-current="isNavItemActive(item, route, isExactActive) ? 'page' : undefined"
            class="flex min-h-11 items-center gap-gutter-sm rounded-md px-gutter-sm font-label text-label-lg text-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-surface-container hover:text-primary focus-visible:outline-2 focus-visible:outline-primary aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-on-accent"
            @click="navigate"
          >
            <component :is="item.icon" class="size-5 shrink-0" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </a>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
