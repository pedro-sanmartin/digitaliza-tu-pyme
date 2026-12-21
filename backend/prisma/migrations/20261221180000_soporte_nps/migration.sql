-- Spec 4D-1: respuesta de soporte, estados y categorías de tickets, y límites de la encuesta NPS.
-- DropIndex
DROP INDEX "encuestas_nps_tienda_id_idx";

-- AlterTable
ALTER TABLE "tickets_soporte" ADD COLUMN     "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "respondido_en" TIMESTAMPTZ(3),
ADD COLUMN     "respondido_por" UUID,
ADD COLUMN     "respuesta" TEXT;

-- CreateIndex
CREATE INDEX "encuestas_nps_tienda_id_creado_en_idx" ON "encuestas_nps"("tienda_id", "creado_en");

-- CreateIndex
CREATE INDEX "tickets_soporte_estado_creado_en_idx" ON "tickets_soporte"("estado", "creado_en");

-- CreateIndex
CREATE INDEX "tickets_soporte_respondido_por_idx" ON "tickets_soporte"("respondido_por");

-- AddForeignKey
ALTER TABLE "tickets_soporte" ADD CONSTRAINT "tickets_soporte_respondido_por_fkey" FOREIGN KEY ("respondido_por") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- tickets_soporte · estados, categorías, largos y respuesta (spec 4D-1)
ALTER TABLE "tickets_soporte"
  ADD CONSTRAINT "tickets_soporte_estado_chk" CHECK ("estado" IN ('abierto', 'en_curso', 'resuelto')),
  ADD CONSTRAINT "tickets_soporte_categoria_chk" CHECK ("categoria" IN ('cuenta', 'pagos', 'catalogo', 'pedidos', 'otro')),
  ADD CONSTRAINT "tickets_soporte_asunto_chk" CHECK (char_length(btrim("asunto")) BETWEEN 4 AND 160),
  ADD CONSTRAINT "tickets_soporte_descripcion_chk" CHECK (char_length(btrim("descripcion")) BETWEEN 10 AND 2000),
  ADD CONSTRAINT "tickets_soporte_respuesta_chk" CHECK ("respuesta" IS NULL OR char_length("respuesta") <= 2000),
  ADD CONSTRAINT "tickets_soporte_resuelto_chk" CHECK ("estado" <> 'resuelto' OR "respuesta" IS NOT NULL);

-- encuestas_nps · comentario acotado (el puntaje 0 a 10 ya lo valida encuestas_puntaje_chk desde init)
ALTER TABLE "encuestas_nps"
  ADD CONSTRAINT "encuestas_nps_comentario_chk" CHECK ("comentario" IS NULL OR char_length("comentario") <= 500);
