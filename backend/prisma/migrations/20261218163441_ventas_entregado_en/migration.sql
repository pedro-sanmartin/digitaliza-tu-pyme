-- AlterTable
ALTER TABLE "ventas" ADD COLUMN     "entregado_en" TIMESTAMPTZ(3);

-- CreateIndex
CREATE INDEX "ventas_tienda_id_entregado_en_idx" ON "ventas"("tienda_id", "entregado_en");

-- Spec 3A-1: los pedidos ya entregados toman su fecha de creación como fecha de entrega.
UPDATE "ventas" SET "entregado_en" = "creado_en" WHERE "estado" = 'entregado';

-- Un pedido tiene fecha de entrega si y solo si está entregado.
ALTER TABLE "ventas"
  ADD CONSTRAINT "ventas_entregado_en_chk" CHECK (("estado" = 'entregado') = ("entregado_en" IS NOT NULL));
