import { randomUUID } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import { ROLES, signAccessToken, type Role } from '../../shared/auth/access-token.js'
import { generateRefreshToken, hashRefreshToken } from '../../shared/auth/refresh-token.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { AuthRepository, type UserRecord } from './auth.repository.js'
import type { LoginBody, RegisterBody, UserDto } from './auth.schemas.js'
import { lockoutMinutes, lockRemainingSeconds } from './lockout.js'

/** Reglas de autenticación (spec 0C-1). Las rutas solo traducen HTTP ↔ este servicio. */

export const MAX_ACTIVE_SESSIONS = 5

export interface AuthConfig {
  accessSecret: string
  refreshSecret: string
  accessTtlSeconds: number
  refreshTtlSeconds: number
  bcryptRounds: number
}

export interface RequestMeta {
  ip: string | undefined
  userAgent: string | undefined
  correlationId: string
}

export interface IssuedSession {
  user: UserDto
  accessToken: string
  expiresIn: number
  refreshToken: string
}

const INVALID_CREDENTIALS = 'Correo o contraseña incorrectos.'
const SESSION_EXPIRED = 'Tu sesión expiró. Vuelve a iniciar sesión.'
const EMAIL_TAKEN = 'Ya existe una cuenta con ese correo. Inicia sesión o usa otro correo.'

const toRole = (role: string): Role => (ROLES as readonly string[]).includes(role) ? (role as Role) : 'admin_tienda'

export const toUserDto = (user: Pick<UserRecord, 'id' | 'name' | 'email' | 'role'>): UserDto => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: toRole(user.role),
})

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
}

function tooManyAttempts(seconds: number): HttpError {
  const minutes = Math.max(1, Math.ceil(seconds / 60))
  return new HttpError(
    429,
    `Hiciste demasiados intentos. Intenta nuevamente en ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`,
    undefined,
    { 'retry-after': String(seconds) },
  )
}

export class AuthService {
  private readonly repo: AuthRepository
  /** Hash fijo para comparar cuando el correo no existe: iguala el tiempo de respuesta. */
  private dummyHash: Promise<string> | undefined

  constructor(
    private readonly db: PrismaClient,
    private readonly config: AuthConfig,
    private readonly clock: Clock,
  ) {
    this.repo = new AuthRepository(db)
  }

  async register(body: RegisterBody, meta: RequestMeta): Promise<IssuedSession> {
    if (await this.repo.findUserByEmail(body.email)) throw new HttpError(409, EMAIL_TAKEN)
    const passwordHash = await bcrypt.hash(body.password, this.config.bcryptRounds)
    const now = this.clock()
    let user: UserRecord
    try {
      user = await this.repo.createUser({ name: body.name, email: body.email, passwordHash, consentAt: now })
    } catch (error) {
      if (isUniqueViolation(error)) throw new HttpError(409, EMAIL_TAKEN)
      throw error
    }
    await recordAudit(this.db, {
      action: 'auth.registro',
      entity: 'usuario',
      entityId: user.id,
      actorId: user.id,
      newValue: { rol: user.role, consentimiento_fecha: now.toISOString() },
      correlationId: meta.correlationId,
    })
    return this.startSession(user, meta, randomUUID())
  }

  async login(body: LoginBody, meta: RequestMeta): Promise<IssuedSession> {
    const now = this.clock()
    const user = await this.repo.findUserByEmail(body.email)

    if (!user) {
      await bcrypt.compare(body.password, await this.getDummyHash())
      await recordAudit(this.db, {
        action: 'auth.login_fallido',
        entity: 'usuario',
        entityId: 'desconocido',
        reason: 'correo sin cuenta',
        correlationId: meta.correlationId,
      })
      throw new HttpError(401, INVALID_CREDENTIALS)
    }

    const locked = lockRemainingSeconds(user.lockedUntil, now)
    if (locked > 0) throw tooManyAttempts(locked)

    const valid = await bcrypt.compare(body.password, user.passwordHash)
    if (!valid || !user.active) {
      await this.registerFailure(user, now, meta, valid ? 'cuenta inactiva' : 'contraseña incorrecta')
      throw new HttpError(401, INVALID_CREDENTIALS)
    }

    if (user.failedLogins > 0 || user.lockedUntil) await this.repo.resetFailedLogins(user.id)
    return this.startSession(user, meta, randomUUID())
  }

  async refresh(refreshToken: string, meta: RequestMeta): Promise<IssuedSession> {
    const now = this.clock()
    const session = await this.repo.findSessionByHash(hashRefreshToken(refreshToken, this.config.refreshSecret))
    if (!session) throw new HttpError(401, SESSION_EXPIRED)

    if (session.revokedAt) {
      // Solo un token ya rotado indica robo; uno cerrado por logout o por el límite de sesiones no.
      if (session.revokedReason === 'rotacion') {
        await this.handleReuse(session.user.id, now, meta)
      }
      throw new HttpError(401, SESSION_EXPIRED)
    }
    if (session.expiresAt <= now || !session.user.active) throw new HttpError(401, SESSION_EXPIRED)

    // Rotación: el token usado se revoca y la misma familia recibe uno nuevo, todo o nada.
    return this.db.$transaction(async (tx) => {
      const repo = new AuthRepository(tx)
      if (!(await repo.revokeSessionIfActive(session.id, now, 'rotacion'))) {
        // Dos refresh simultáneos con el mismo token (p. ej. dos pestañas): gana el primero y este
        // recibe 401 sin revocar todo; si el token vuelve a usarse después, sí cuenta como reutilización.
        throw new HttpError(401, SESSION_EXPIRED)
      }
      return this.issue(repo, session.user, meta, session.familyId, now)
    })
  }

  async logout(refreshToken: string | undefined, meta: RequestMeta): Promise<void> {
    if (!refreshToken) return
    const now = this.clock()
    const session = await this.repo.findSessionByHash(hashRefreshToken(refreshToken, this.config.refreshSecret))
    if (!session || !(await this.repo.revokeSessionIfActive(session.id, now, 'logout'))) return
    await recordAudit(this.db, {
      action: 'auth.logout',
      entity: 'sesion',
      entityId: session.id,
      actorId: session.user.id,
      correlationId: meta.correlationId,
    })
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.repo.findUserById(userId)
    if (!user || !user.active) throw new HttpError(401, SESSION_EXPIRED)
    return toUserDto(user)
  }

  async isActiveUser(userId: string): Promise<boolean> {
    const user = await this.repo.findUserById(userId)
    return Boolean(user?.active)
  }

  private async startSession(user: UserRecord, meta: RequestMeta, familyId: string): Promise<IssuedSession> {
    const now = this.clock()
    const issued = await this.issue(this.repo, user, meta, familyId, now)
    await this.repo.revokeOldestSessions(user.id, MAX_ACTIVE_SESSIONS, now)
    return issued
  }

  private async issue(
    repo: AuthRepository,
    user: Pick<UserRecord, 'id' | 'name' | 'email' | 'role'>,
    meta: RequestMeta,
    familyId: string,
    now: Date,
  ): Promise<IssuedSession> {
    const refreshToken = generateRefreshToken()
    await repo.createSession({
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken, this.config.refreshSecret),
      familyId,
      expiresAt: new Date(now.getTime() + this.config.refreshTtlSeconds * 1000),
      ip: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 255) ?? null,
    })
    const dto = toUserDto(user)
    const accessToken = signAccessToken(
      { userId: dto.id, role: dto.role },
      this.config.accessSecret,
      this.config.accessTtlSeconds,
      now,
    )
    return { user: dto, accessToken, expiresIn: this.config.accessTtlSeconds, refreshToken }
  }

  private async registerFailure(user: UserRecord, now: Date, meta: RequestMeta, reason: string): Promise<void> {
    const failures = await this.repo.addFailedLogin(user.id)
    await recordAudit(this.db, {
      action: 'auth.login_fallido',
      entity: 'usuario',
      entityId: user.id,
      actorId: user.id,
      newValue: { intentos_fallidos: failures },
      reason,
      correlationId: meta.correlationId,
    })
    const minutes = lockoutMinutes(failures)
    if (minutes === 0) return
    const until = new Date(now.getTime() + minutes * 60_000)
    await this.repo.lockUntil(user.id, until)
    await recordAudit(this.db, {
      action: 'auth.bloqueo',
      entity: 'usuario',
      entityId: user.id,
      actorId: user.id,
      newValue: { bloqueado_hasta: until.toISOString(), intentos_fallidos: failures },
      reason: `${minutes} min tras ${failures} intentos fallidos`,
      correlationId: meta.correlationId,
    })
  }

  /** Un refresh ya rotado volvió a usarse: posible robo, se cierran todas las sesiones (STACK §7). */
  private async handleReuse(userId: string, now: Date, meta: RequestMeta): Promise<void> {
    const revoked = await this.repo.revokeAllSessions(userId, now)
    await recordAudit(this.db, {
      action: 'auth.reuso_refresh',
      entity: 'usuario',
      entityId: userId,
      actorId: userId,
      newValue: { sesiones_revocadas: revoked },
      reason: 'se reutilizó un refresh token ya rotado',
      correlationId: meta.correlationId,
    })
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= bcrypt.hash(randomUUID(), this.config.bcryptRounds)
    return this.dummyHash
  }
}
