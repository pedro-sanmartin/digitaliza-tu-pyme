<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import { DESKTOP_FOOTER_NAV, DESKTOP_NAV, MOBILE_NAV, STORE_BRAND_PLACEHOLDER, STORE_HOME } from '@/app/navigation'
import CookieBanner from '@/app/CookieBanner.vue'
import { consent } from '@/app/consent'
import { SITE_LINKS } from '@/app/site-links'
import { useLogout } from '@/features/auth'
import { InventoryBell } from '@/features/inventory'
import { AdminLayout, FocusLayout, PublicLayout, StoreLayout } from '@/shared/layouts'
import { useSessionStore } from '@/stores/session'

// El layout lo declara cada ruta en meta.layout (spec 0D-1); sin layout, la ruta se muestra sola.
const route = useRoute()
const session = useSessionStore()
const { logout, loggingOut } = useLogout()
</script>

<template>
  <StoreLayout
    v-if="route.meta.layout === 'store'"
    :mobile-nav="MOBILE_NAV"
    :desktop-nav="DESKTOP_NAV"
    :desktop-footer-nav="DESKTOP_FOOTER_NAV"
    :brand-name="STORE_BRAND_PLACEHOLDER"
    :home-to="STORE_HOME"
  >
    <RouterView />
    <template #header-end>
      <InventoryBell />
    </template>
  </StoreLayout>
  <FocusLayout v-else-if="route.meta.layout === 'focus'">
    <RouterView />
  </FocusLayout>
  <PublicLayout
    v-else-if="route.meta.layout === 'public'"
    :authenticated="session.isAuthenticated"
    :app-to="STORE_HOME"
    :footer-links="SITE_LINKS"
    :full-width="route.meta.fullWidth"
    :cookie-preferences="consent.enabled"
    @cookie-preferences="consent.reopen()"
  >
    <RouterView />
  </PublicLayout>
  <AdminLayout v-else-if="route.meta.layout === 'admin'" :title="route.meta.title" :logging-out="loggingOut" @logout="logout">
    <RouterView />
  </AdminLayout>
  <RouterView v-else />
  <CookieBanner />
</template>
