import { describe, expect, it } from 'vitest'
import { EnvError, loadEnv } from '../../src/config/env.js'

const STRONG_A = 'q7Vb3kPz9XmL2wRt8YcN4hJs6FdG1aEu0oIv5ZxQ'
const STRONG_B = 'Hn2Lp8Wq4Rz6Tv1Ys9Xb3Mc7Kd5Fg0Ja2Ue4Oi6P'

const base = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/digitalizatupyme',
  JWT_SECRET: STRONG_A,
  JWT_REFRESH_SECRET: STRONG_B,
}

function issuesOf(source: NodeJS.ProcessEnv): readonly string[] {
  try {
    loadEnv(source)
  } catch (error) {
    if (error instanceof EnvError) return error.issues
    throw error
  }
  return []
}

describe('loadEnv', () => {
  it('aplica valores por defecto y convierte tipos', () => {
    const env = loadEnv({ ...base, PORT: '4000', TRUST_PROXY: '1' })
    expect(env).toMatchObject({ NODE_ENV: 'development', PORT: 4000, TRUST_PROXY: 1, LOG_LEVEL: 'info' })
    expect(env.CORS_ORIGIN).toBeUndefined()
  })

  it('convierte las expiraciones a segundos y usa valores por defecto', () => {
    const env = loadEnv({ ...base, JWT_ACCESS_EXPIRATION: '30m' })
    expect(env).toMatchObject({ JWT_ACCESS_EXPIRATION: 1_800, JWT_REFRESH_EXPIRATION: 604_800, BCRYPT_ROUNDS: 12 })
    expect(env.APP_ORIGIN).toBe('http://localhost:5173')
  })

  it.each(['15', '15x', '0m', 'm15', '1.5h'])('rechaza la expiración con formato inválido: %s', (value) => {
    expect(issuesOf({ ...base, JWT_REFRESH_EXPIRATION: value })).toEqual([
      'JWT_REFRESH_EXPIRATION: debe tener el formato <número><s|m|h|d>, p. ej. 15m',
    ])
  })

  it('exige al menos 12 rondas de bcrypt fuera de test', () => {
    expect(issuesOf({ ...base, BCRYPT_ROUNDS: '10' })).toEqual([
      'BCRYPT_ROUNDS: debe ser al menos 12 (solo las pruebas pueden usar menos)',
    ])
    expect(loadEnv({ ...base, NODE_ENV: 'test', BCRYPT_ROUNDS: '4' }).BCRYPT_ROUNDS).toBe(4)
  })

  it('solo permite desactivar los límites por IP en test', () => {
    expect(loadEnv({ ...base, NODE_ENV: 'test', RATE_LIMIT_DISABLED: 'true' }).RATE_LIMIT_DISABLED).toBe(true)
    expect(loadEnv(base).RATE_LIMIT_DISABLED).toBe(false)
    expect(issuesOf({ ...base, RATE_LIMIT_DISABLED: 'true' })).toEqual(['RATE_LIMIT_DISABLED: solo se permite con NODE_ENV=test'])
  })

  it('trata las variables vacías como no definidas', () => {
    expect(loadEnv({ ...base, CORS_ORIGIN: '' }).CORS_ORIGIN).toBeUndefined()
  })

  it('exige DATABASE_URL con formato postgresql', () => {
    expect(issuesOf({ ...base, DATABASE_URL: undefined })).toEqual(['DATABASE_URL: es obligatoria'])
    expect(issuesOf({ ...base, DATABASE_URL: 'mysql://x' })).toEqual(['DATABASE_URL: debe ser una URL postgresql://'])
  })

  it('en desarrollo acepta los secretos de ejemplo', () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: 'cambiar-por-un-secreto', JWT_REFRESH_SECRET: 'x' })).not.toThrow()
  })

  describe('en producción', () => {
    const prod = { ...base, NODE_ENV: 'production', APP_ORIGIN: 'https://digitalizatupyme.vercel.app' }

    it('arranca con secretos fuertes y distintos', () => {
      expect(() => loadEnv(prod)).not.toThrow()
    })

    it('rechaza un secreto de ejemplo', () => {
      const issues = issuesOf({ ...prod, JWT_SECRET: 'cambiar-por-un-secreto-aleatorio-de-al-menos-32-bytes' })
      expect(issues).toEqual(['JWT_SECRET: no puede ser el valor de ejemplo'])
    })

    it('rechaza un secreto de menos de 32 bytes', () => {
      expect(issuesOf({ ...prod, JWT_REFRESH_SECRET: 'corto' })).toEqual(['JWT_REFRESH_SECRET: debe medir al menos 32 bytes'])
    })

    it('rechaza secretos iguales', () => {
      expect(issuesOf({ ...prod, JWT_REFRESH_SECRET: STRONG_A })).toEqual(['JWT_REFRESH_SECRET: debe ser distinto de JWT_SECRET'])
    })

    it('informa todos los problemas juntos, aunque falten otras variables', () => {
      expect(issuesOf({ NODE_ENV: 'production', JWT_SECRET: 'corto', JWT_REFRESH_SECRET: 'corto' })).toEqual([
        'DATABASE_URL: es obligatoria',
        'APP_ORIGIN: es obligatoria en producción',
        'JWT_SECRET: debe medir al menos 32 bytes',
        'JWT_REFRESH_SECRET: debe medir al menos 32 bytes',
        'JWT_REFRESH_SECRET: debe ser distinto de JWT_SECRET',
      ])
    })

    it('el mensaje nombra la variable sin mostrar su valor', () => {
      const weak = 'corto-y-secreto'
      let message = ''
      try {
        loadEnv({ ...prod, JWT_SECRET: weak })
      } catch (error) {
        message = (error as Error).message
      }
      expect(message).toContain('JWT_SECRET')
      expect(message).not.toContain(weak)
    })
  })
})
