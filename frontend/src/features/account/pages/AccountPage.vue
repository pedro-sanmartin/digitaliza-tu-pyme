<script setup lang="ts">
import { LogOut } from '@lucide/vue'
import { useLogout } from '@/features/auth'
import { PaymentHistory, PaymentResult, PlanCheckout } from '@/features/payments'
import { MyPlanCard } from '@/features/plans'
import { useMyStore } from '@/features/store'
import { SupportCard } from '@/features/support'
import { AppButton, AppCard } from '@/shared/ui'
import PrivacyCard from '../components/PrivacyCard.vue'
import ProfileCard from '../components/ProfileCard.vue'
import StoreCard from '../components/StoreCard.vue'

/**
 * Mi cuenta (D-18). El h1 "Mi cuenta" lo pone el header del shell de tienda. Lo de la tienda ("Tu tienda",
 * "Mi plan" de 4A-1 y 4B-1, "Soporte") se muestra solo con la tienda creada; editar y "Privacidad y datos": 4D-1.
 */
const { logout, loggingOut } = useLogout()
const store = useMyStore()
</script>

<template>
  <!--
    5A-2 (ajuste 4): desde 1280 px, dos columnas parejas a todo el ancho: tus datos, la tienda y el plan a la izquierda;
    soporte, privacidad y sesión a la derecha. Abajo de 1280 px las columnas no generan caja (display: contents) y
    queda una sola columna en el mismo orden.
  -->
  <div class="flex max-w-2xl flex-col gap-gutter-lg xl:grid xl:max-w-none xl:grid-cols-2 xl:items-start">
    <div class="contents xl:flex xl:flex-col xl:gap-gutter-lg">
      <ProfileCard />

      <StoreCard v-if="store.data.value" :key="store.data.value.id" :store="store.data.value" />

      <MyPlanCard v-if="store.data.value">
        <template #notice><PaymentResult /></template>
        <PlanCheckout />
        <PaymentHistory />
      </MyPlanCard>
    </div>

    <div class="contents xl:flex xl:flex-col xl:gap-gutter-lg">
      <SupportCard v-if="store.data.value" />

      <PrivacyCard />

      <AppCard as="section" padding="lg" aria-labelledby="cuenta-sesion" class="flex flex-col items-start gap-gutter-md">
        <div class="flex flex-col gap-gutter-xs">
          <h2 id="cuenta-sesion" class="font-headline text-title-lg text-on-surface">Sesión</h2>
          <p class="font-body text-body-md text-on-surface-variant">
            Si usaste un computador o celular compartido, cierra tu sesión al terminar.
          </p>
        </div>
        <AppButton variant="secondary" :icon="LogOut" :loading="loggingOut" @click="logout">Cerrar sesión</AppButton>
      </AppCard>
    </div>
  </div>
</template>
