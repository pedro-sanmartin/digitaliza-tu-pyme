# ADR-0002 — Prisma como ORM
**Estado:** Propuesta · **Fecha:** 2026-12-16 · **Aprobó:** pendiente (Pedro San Martín)

## Contexto
El backend es Node + Express + TypeScript `strict` sobre PostgreSQL. El estándar exige esquema solo por migraciones versionadas, consultas parametrizadas, sin N+1 y DTOs separados de las entidades. El ER entregado tiene 13 tablas con nombres en español (D-20). El backend lo implementan Pedro + IA, que necesitan productividad alta con poca configuración.

## Opciones consideradas
1. **Prisma ORM 7.x**: esquema declarativo (`schema.prisma`), `prisma migrate` y cliente generado y tipado.
2. **TypeORM**: entidades con decoradores, migraciones generadas y patrón Active Record o Data Mapper.
3. **Drizzle ORM**: esquema en TypeScript, cercano a SQL, con migraciones con `drizzle-kit`.

## Decisión
**Prisma ORM** (última estable 7.10.x; la 8.0 está en RC y se evalúa al salir estable), con modelos en inglés mapeados a las tablas del ER (`@@map` / `@map`) y seed demo idempotente en `prisma/seed.ts`.

## Motivos
- **Tipado de punta a punta:** las consultas devuelven tipos exactos según `select`/`include`, sin `any`. TypeORM pierde tipos en relaciones y en el query builder.
- **Migraciones confiables:** `migrate dev` / `migrate deploy` con historial SQL versionado y revisable en el PR. TypeORM tiene una historia conocida de migraciones generadas inconsistentes.
- **Proyecciones explícitas** (`select`) que facilitan los DTOs por rol y evitan exponer columnas como `password_hash`.
- **Madurez y documentación:** más adopción y material para un equipo académico que Drizzle, cuyo enfoque cercano a SQL exige más conocimiento de SQL para el mismo resultado.
- `@@map` permite respetar el ER en español sin perder la convención de código en inglés.

## Consecuencias
- **Beneficios:** productividad, seguridad de tipos y migraciones auditables.
- **Costos:** paso de generación del cliente (`prisma generate`) en build y CI; consultas muy específicas (reportes agregados) pueden requerir `$queryRaw` parametrizado (`Prisma.sql`), nunca concatenado.
- **Riesgos:** cambios de versión mayor (7 → 8) con cambios de configuración; se fija la versión y se actualiza con un ADR o tarjeta propia.
