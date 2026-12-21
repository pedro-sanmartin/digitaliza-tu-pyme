-- AlterTable
ALTER TABLE "pagos" ADD COLUMN     "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "codigo_autorizacion" VARCHAR(20),
ADD COLUMN     "codigo_respuesta" INTEGER,
ADD COLUMN     "creado_por" UUID,
ADD COLUMN     "detalle" VARCHAR(500),
ADD COLUMN     "meses" SMALLINT,
ADD COLUMN     "orden_compra" VARCHAR(26),
ADD COLUMN     "plan_id" INTEGER,
ADD COLUMN     "tienda_id" UUID,
ADD COLUMN     "ultimos_digitos" VARCHAR(4);

-- CreateIndex
CREATE UNIQUE INDEX "pagos_orden_compra_key" ON "pagos"("orden_compra");

-- CreateIndex
CREATE INDEX "pagos_tienda_id_creado_en_idx" ON "pagos"("tienda_id", "creado_en");

-- CreateIndex
CREATE INDEX "pagos_estado_creado_en_idx" ON "pagos"("estado", "creado_en");

-- CreateIndex
CREATE INDEX "pagos_plan_id_idx" ON "pagos"("plan_id");

-- CreateIndex
CREATE INDEX "pagos_creado_por_idx" ON "pagos"("creado_por");

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_creado_por_fkey" FOREIGN KEY ("creado_por") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Spec 4B-1 (decisión 2): un pago va a una tienda (suscripción) o a una venta (fase posterior, D-11).
ALTER TABLE "pagos" DROP CONSTRAINT "pagos_destino_chk";
ALTER TABLE "pagos" DROP CONSTRAINT "pagos_estado_chk";
ALTER TABLE "pagos"
  ADD CONSTRAINT "pagos_destino_chk" CHECK (num_nonnulls("venta_id", "tienda_id") >= 1),
  ADD CONSTRAINT "pagos_estado_chk" CHECK ("estado" IN ('pendiente', 'aprobado', 'rechazado', 'anulado')),
  ADD CONSTRAINT "pagos_meses_chk" CHECK ("meses" IS NULL OR "meses" BETWEEN 1 AND 12),
  ADD CONSTRAINT "pagos_suscripcion_datos_chk" CHECK ("tienda_id" IS NULL OR ("plan_id" IS NOT NULL AND "meses" IS NOT NULL)),
  ADD CONSTRAINT "pagos_ultimos_digitos_chk" CHECK ("ultimos_digitos" IS NULL OR "ultimos_digitos" ~ '^[0-9]{4}$');
