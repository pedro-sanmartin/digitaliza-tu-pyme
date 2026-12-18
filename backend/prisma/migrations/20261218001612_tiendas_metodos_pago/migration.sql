-- AlterTable
ALTER TABLE "tiendas" ADD COLUMN     "metodos_pago" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Restricción agregada a mano (spec 1B-1, decisión 3): solo los métodos del paso 4 del onboarding (D-22).
ALTER TABLE "tiendas"
  ADD CONSTRAINT "tiendas_metodos_pago_chk" CHECK (
    "metodos_pago" <@ ARRAY['efectivo', 'transferencia', 'a_coordinar']::TEXT[]
  );
