-- Spec 4C-1: id del pago en la pasarela (Mercado Pago), único por pasarela.
-- AlterTable
ALTER TABLE "pagos" ADD COLUMN     "id_pago_pasarela" VARCHAR(40);

-- CreateIndex
CREATE UNIQUE INDEX "pagos_pasarela_id_pago_pasarela_key" ON "pagos"("pasarela", "id_pago_pasarela");
