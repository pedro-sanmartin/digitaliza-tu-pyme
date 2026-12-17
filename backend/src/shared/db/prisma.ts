import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client.js'

export type { PrismaClient }

/** Prisma 7 exige un adaptador de driver; usamos `pg` (spec 0B-1, alcance 4). */
export function createPrisma(databaseUrl: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl, connectionTimeoutMillis: 2_000 })
  return new PrismaClient({ adapter })
}
