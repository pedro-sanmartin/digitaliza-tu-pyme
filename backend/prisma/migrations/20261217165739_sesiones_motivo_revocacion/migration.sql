-- AlterTable
ALTER TABLE "sesiones" ADD COLUMN     "motivo_revocacion" VARCHAR(20);

-- Restricciones agregadas a mano (spec 0C-1): motivo válido y presente solo en sesiones revocadas.
ALTER TABLE "sesiones"
  ADD CONSTRAINT "sesiones_motivo_revocacion_chk" CHECK (
    "motivo_revocacion" IS NULL OR "motivo_revocacion" IN ('rotacion', 'logout', 'limite', 'reuso')
  ),
  ADD CONSTRAINT "sesiones_revocacion_coherente_chk" CHECK (("revocada_en" IS NULL) = ("motivo_revocacion" IS NULL));
