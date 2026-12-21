import { randomUUID } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { recordAudit } from '../../shared/audit/audit.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { toUserDto } from '../auth/auth.service.js'
import type { UserDto } from '../auth/auth.schemas.js'
import { DEMO_USER } from '../demo/demo-data.js'
import type { AccountExport, DeleteAccountBody, UpdateAccountBody } from './account.schemas.js'

/**
 * Mi cuenta (spec 4D-1): editar el nombre, descargar los datos y eliminar la cuenta (Ley 19.628). Eliminar
 * anonimiza lo personal y conserva las ventas, pagos y suscripciones sin nombres, para la contabilidad.
 */

export const WRONG_PASSWORD = 'La contraseña no es correcta.'
export const DEMO_PROTECTED = 'La cuenta de demostración no se puede eliminar.'
const SESSION_EXPIRED = 'Tu sesión expiró. Vuelve a iniciar sesión.'

/** Datos con que quedan una cuenta, su tienda y sus clientes después de eliminarla. */
export const DELETED = {
  userName: 'Cuenta eliminada',
  storeName: 'Tienda eliminada',
  customerName: 'Cliente eliminado',
  /** `.invalid` (RFC 2606) nunca recibe correos; el correo original queda libre para registrarse otra vez. */
  email: (userId: string) => `eliminada-${userId}@cuentas.invalid`,
  slug: (storeId: string) => `eliminada-${storeId.replaceAll('-', '').slice(0, 12)}`,
  /** No es un hash de bcrypt: ninguna contraseña coincide. */
  passwordHash: '!cuenta-eliminada',
} as const

export class AccountService {
  constructor(
    private readonly db: PrismaClient,
    private readonly clock: Clock,
  ) {}

  /** `PATCH /account/me`: cambia el nombre, con auditoría. */
  async update(actor: Actor, body: UpdateAccountBody): Promise<UserDto> {
    const user = await this.activeUser(actor.userId)
    const updated = await this.db.$transaction(async (tx) => {
      const saved = await tx.user.update({ where: { id: user.id }, data: { name: body.name } })
      await recordAudit(tx, {
        action: 'user.update',
        entity: 'usuario',
        entityId: user.id,
        actorId: user.id,
        storeId: user.store?.id ?? null,
        previousValue: { name: user.name },
        newValue: { name: body.name },
        correlationId: actor.correlationId,
      })
      return saved
    })
    return toUserDto(updated)
  }

  /** `GET /account/export`: todos los datos de la cuenta y su tienda, sin la contraseña. */
  async export(actor: Actor): Promise<AccountExport> {
    const user = await this.activeUser(actor.userId)
    const storeId = user.store?.id ?? null
    const byStore = { where: { storeId: storeId ?? '00000000-0000-0000-0000-000000000000' } }
    const [store, categories, products, orders, subscriptions, payments, supportTickets, npsSurveys] = await Promise.all([
      storeId ? this.db.store.findUnique({ where: { id: storeId }, include: { plan: { select: { code: true, name: true } } } }) : null,
      this.db.category.findMany({ ...byStore, orderBy: { id: 'asc' } }),
      this.db.product.findMany({ ...byStore, include: { inventory: true, category: { select: { name: true } } }, orderBy: { createdAt: 'asc' } }),
      this.db.order.findMany({ ...byStore, include: { items: true }, orderBy: { createdAt: 'asc' } }),
      this.db.subscription.findMany({ ...byStore, include: { plan: { select: { code: true } } }, orderBy: { createdAt: 'asc' } }),
      this.db.payment.findMany({
        ...byStore,
        select: {
          id: true,
          gateway: true,
          months: true,
          amountClp: true,
          status: true,
          cardLast4: true,
          buyOrder: true,
          createdAt: true,
          paidAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.db.supportTicket.findMany({
        where: { userId: user.id },
        select: { id: true, subject: true, category: true, description: true, status: true, reply: true, repliedAt: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.db.npsSurvey.findMany({
        where: { userId: user.id },
        select: { score: true, comment: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ])
    const now = this.clock()
    await recordAudit(this.db, {
      action: 'account.export',
      entity: 'usuario',
      entityId: user.id,
      actorId: user.id,
      storeId,
      newValue: { orders: orders.length, products: products.length },
      correlationId: actor.correlationId,
    })
    return {
      exportedAt: now.toISOString(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        privacyConsentAt: user.privacyConsentAt?.toISOString() ?? null,
        createdAt: user.createdAt.toISOString(),
      },
      store: store ? toPlain(store) : null,
      categories: categories.map(toPlain),
      products: products.map(toPlain),
      orders: orders.map(toPlain),
      subscriptions: subscriptions.map(toPlain),
      payments: payments.map(toPlain),
      supportTickets: supportTickets.map(toPlain),
      npsSurveys: npsSurveys.map(toPlain),
    }
  }

  /**
   * `DELETE /account/me` (decisión 4): con la contraseña, anonimiza la cuenta, la tienda y los clientes de sus
   * pedidos, borra sesiones, tickets y encuestas, y despublica los productos. Todo en una transacción.
   */
  async delete(actor: Actor, body: DeleteAccountBody): Promise<void> {
    const user = await this.activeUser(actor.userId)
    if (!(await bcrypt.compare(body.password, user.passwordHash))) throw new HttpError(401, WRONG_PASSWORD)
    if (user.email === DEMO_USER.email) throw new HttpError(409, DEMO_PROTECTED)

    const storeId = user.store?.id ?? null
    await this.db.$transaction(async (tx) => {
      let anonymizedOrders = 0
      if (storeId) {
        await tx.store.update({
          where: { id: storeId },
          data: {
            name: DELETED.storeName,
            slug: DELETED.slug(storeId),
            description: null,
            logoUrl: null,
            active: false,
          },
        })
        await tx.product.updateMany({ where: { storeId }, data: { published: false } })
        const orders = await tx.order.updateMany({
          where: { storeId },
          data: { customerName: DELETED.customerName, customerEmail: null, customerPhone: null },
        })
        anonymizedOrders = orders.count
      }
      await tx.supportTicket.deleteMany({ where: { userId: user.id } })
      await tx.npsSurvey.deleteMany({ where: { userId: user.id } })
      await tx.session.deleteMany({ where: { userId: user.id } })
      await tx.user.update({
        where: { id: user.id },
        data: {
          name: DELETED.userName,
          email: DELETED.email(user.id),
          phone: null,
          passwordHash: DELETED.passwordHash,
          active: false,
          failedLogins: 0,
          lockedUntil: null,
        },
      })
      await recordAudit(tx, {
        action: 'account.delete',
        entity: 'usuario',
        entityId: user.id,
        actorId: user.id,
        storeId,
        // Sin datos personales: solo qué se hizo.
        newValue: { anonymized: true, anonymizedOrders, deletionId: randomUUID() },
        correlationId: actor.correlationId,
      })
    })
  }

  private async activeUser(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId }, include: { store: { select: { id: true } } } })
    if (!user || !user.active) throw new HttpError(401, SESSION_EXPIRED)
    return user
  }
}

/** Fechas a ISO y sin campos internos de la base. */
function toPlain(value: object): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>
}
