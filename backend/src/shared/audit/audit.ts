import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'

/**
 * Registro de auditoría (.cursorrules §8): actor, fecha, entidad, valor anterior y nuevo, y motivo.
 * Nunca recibe contraseñas, tokens, cookies ni hashes.
 */
export interface AuditEntry {
  action: string
  entity: string
  entityId: string
  actorId?: string | null
  storeId?: string | null
  previousValue?: Prisma.InputJsonValue
  newValue?: Prisma.InputJsonValue
  reason?: string
  correlationId?: string
}

type AuditWriter = Pick<PrismaClient, 'auditLog'> | Prisma.TransactionClient

export async function recordAudit(db: AuditWriter, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      actorId: entry.actorId ?? null,
      storeId: entry.storeId ?? null,
      ...(entry.previousValue !== undefined && { previousValue: entry.previousValue }),
      ...(entry.newValue !== undefined && { newValue: entry.newValue }),
      reason: entry.reason ?? null,
      correlationId: entry.correlationId ?? null,
    },
  })
}
