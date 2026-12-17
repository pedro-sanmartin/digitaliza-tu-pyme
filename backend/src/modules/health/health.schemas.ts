import { z } from 'zod'

export const HealthLiveSchema = z
  .object({ status: z.literal('ok') })
  .meta({ id: 'HealthLive', description: 'El proceso responde.' })

export const HealthReadySchema = z
  .object({ status: z.literal('ok'), db: z.literal('ok') })
  .meta({ id: 'HealthReady', description: 'El proceso y la base de datos responden.' })

export type HealthLive = z.infer<typeof HealthLiveSchema>
export type HealthReady = z.infer<typeof HealthReadySchema>
