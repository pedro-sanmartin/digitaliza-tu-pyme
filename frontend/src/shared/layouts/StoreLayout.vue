<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute, type RouteLocationRaw } from 'vue-router'
import { ArrowLeft, Store } from '@lucide/vue'
import { AppLogo, BottomNav, SideNav, type NavItem } from '@/shared/ui'
import SkipLink from './SkipLink.vue'

/**
 * Shell de la tienda (spec 0D-1): header fijo, barra lateral desde md (decisión 1.a) y barra
 * inferior en móvil (decisión 2.a). Las acciones propias de cada pantalla van al header con
 * `<HeaderActions>`; el slot `header-end` recibe lo que va en todas (la campana de 2B-2).
 */
defineProps<{
  mobileNav: NavItem[]
  desktopNav: NavItem[]
  desktopFooterNav: NavItem[]
  /** Nombre que muestra el header en Inicio (decisión 4.a: "Mi tienda" hasta 1B-1). */
  brandName: string
  homeTo: RouteLocationRaw
}>()

const route = useRoute()
const isHome = computed(() => route.meta.home === true)
</script>

<template>
  <!-- Al imprimir (Reportes, spec 3C-2) solo queda el contenido: sin navegación y sin alto fijo. -->
  <div class="min-h-dvh bg-surface-container md:flex md:h-dvh md:overflow-hidden print:block print:h-auto print:min-h-0 print:overflow-visible print:bg-surface">
    <SkipLink />

    <aside class="hidden print:hidden w-60 shrink-0 flex-col gap-gutter-lg border-r border-outline-variant bg-surface px-gutter-md py-gutter-lg md:flex">
      <RouterLink
        :to="homeTo"
        class="self-start rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <AppLogo />
      </RouterLink>
      <SideNav :items="desktopNav" :footer-items="desktopFooterNav" />
    </aside>

    <div class="flex min-w-0 flex-1 flex-col md:min-h-0 print:block">
      <header class="sticky top-0 z-30 print:hidden border-b border-outline-variant bg-surface">
        <div class="flex min-h-16 w-full items-center justify-between gap-gutter-md px-page-margin py-gutter-sm md:px-gutter-xl">
          <div class="flex min-w-0 items-center gap-gutter-sm">
            <template v-if="isHome">
              <span class="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-on-accent">
                <Store class="size-5" aria-hidden="true" />
              </span>
              <p class="truncate font-headline text-title-lg font-bold text-primary">{{ brandName }}</p>
            </template>
            <template v-else>
              <RouterLink
                :to="homeTo"
                aria-label="Volver al inicio"
                class="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-on-surface-variant transition-colors duration-state-change ease-state-change hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary md:hidden"
              >
                <ArrowLeft class="size-6" aria-hidden="true" />
              </RouterLink>
              <h1 class="truncate font-headline text-title-lg font-bold text-primary">{{ route.meta.title }}</h1>
            </template>
          </div>
          <div class="flex shrink-0 items-center gap-gutter-xs">
            <div id="header-actions" class="flex shrink-0 items-center gap-gutter-xs"></div>
            <slot name="header-end" />
          </div>
        </div>
      </header>

      <main
        id="contenido"
        tabindex="-1"
        class="flex-1 pb-[calc(--spacing(16)+env(safe-area-inset-bottom))] md:min-h-0 md:overflow-y-auto md:pb-0 print:overflow-visible print:pb-0"
      >
        <!--
          Panel a ancho completo (5A-2, ajuste 1): solo el margen lateral; sin contenedor centrado de ancho fijo.
          Ajuste 5: en escritorio ocupa al menos todo el alto, para que una pantalla (el Inicio) pueda estirarse.
        -->
        <div class="w-full px-page-margin py-gutter-lg md:flex md:min-h-full md:flex-col md:px-gutter-xl md:py-gutter-xl">
          <slot />
        </div>
      </main>
    </div>

    <div class="fixed inset-x-0 bottom-[var(--cookie-banner-h,0px)] z-30 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
      <BottomNav :items="mobileNav" />
    </div>
  </div>
</template>
