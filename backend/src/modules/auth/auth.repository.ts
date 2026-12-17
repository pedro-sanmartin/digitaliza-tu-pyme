import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'

/** Acceso a datos de usuarios y sesiones (rutas → servicio → repositorio). */

type Db = PrismaClient | Prisma.TransactionClient

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  passwordHash: true,
  failedLogins: true,
  lockedUntil: true,
} as const

export type UserRecord = Prisma.UserGetPayload<{ select: typeof USER_SELECT }>

/** Por qué se cerró una sesión (`sesiones.motivo_revocacion`). */
export type RevocationReason = 'rotacion' | 'logout' | 'limite' | 'reuso'

export interface NewSession {
  userId: string
  tokenHash: string
  familyId: string
  expiresAt: Date
  ip: string | null
  userAgent: string | null
}

export class AuthRepository {
  constructor(private readonly db: Db) {}

  findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { email }, select: USER_SELECT })
  }

  findUserById(id: string): Promise<UserRecord | null> {
    return this.db.user.findUnique({ where: { id }, select: USER_SELECT })
  }

  createUser(data: { name: string; email: string; passwordHash: string; consentAt: Date }): Promise<UserRecord> {
    return this.db.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: 'admin_tienda',
        privacyConsent: true,
        privacyConsentAt: data.consentAt,
      },
      select: USER_SELECT,
    })
  }

  /** Suma un fallo de forma atómica y devuelve el total de fallos seguidos. */
  async addFailedLogin(userId: string): Promise<number> {
    const user = await this.db.user.update({
      where: { id: userId },
      data: { failedLogins: { increment: 1 } },
      select: { failedLogins: true },
    })
    return user.failedLogins
  }

  async lockUntil(userId: string, until: Date): Promise<void> {
    await this.db.user.update({ where: { id: userId }, data: { lockedUntil: until } })
  }

  async resetFailedLogins(userId: string): Promise<void> {
    await this.db.user.update({ where: { id: userId }, data: { failedLogins: 0, lockedUntil: null } })
  }

  async createSession(session: NewSession): Promise<void> {
    await this.db.session.create({ data: session })
  }

  findSessionByHash(tokenHash: string) {
    return this.db.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        familyId: true,
        expiresAt: true,
        revokedAt: true,
        revokedReason: true,
        user: { select: USER_SELECT },
      },
    })
  }

  /** Revoca la sesión solo si sigue activa; `false` si otra petición ya la revocó (carrera). */
  async revokeSessionIfActive(id: string, now: Date, reason: RevocationReason): Promise<boolean> {
    const result = await this.db.session.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: now, revokedReason: reason },
    })
    return result.count === 1
  }

  async revokeAllSessions(userId: string, now: Date): Promise<number> {
    const result = await this.db.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now, revokedReason: 'reuso' },
    })
    return result.count
  }

  /** Deja activas solo las `keep` sesiones más recientes del usuario (decisión 4.a). */
  async revokeOldestSessions(userId: string, keep: number, now: Date): Promise<number> {
    const excess = await this.db.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      skip: keep,
      select: { id: true },
    })
    if (excess.length === 0) return 0
    const result = await this.db.session.updateMany({
      where: { id: { in: excess.map((session) => session.id) }, revokedAt: null },
      data: { revokedAt: now, revokedReason: 'limite' },
    })
    return result.count
  }
}
