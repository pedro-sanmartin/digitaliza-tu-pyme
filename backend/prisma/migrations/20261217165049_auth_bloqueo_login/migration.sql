-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "bloqueado_hasta" TIMESTAMPTZ(3),
ADD COLUMN     "intentos_fallidos" INTEGER NOT NULL DEFAULT 0;

-- Restricción agregada a mano (spec 0C-1): el contador nunca es negativo.
ALTER TABLE "usuarios"
  ADD CONSTRAINT "usuarios_intentos_fallidos_chk" CHECK ("intentos_fallidos" >= 0);
