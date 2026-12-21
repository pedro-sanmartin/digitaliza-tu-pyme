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
  <div class="flex max-w-2xl flex-col gap-gutter-lg">
    <ProfileCard />

    <StoreCard v-if="store.data.value" :key="store.data.value.id" :store="store.data.value" />

    <MyPlanCard v-if="store.data.value">
      <template #notice><PaymentResult /></template>
      <PlanCheckout />
      <PaymentHistory />
    </MyPlanCard>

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
</template>
