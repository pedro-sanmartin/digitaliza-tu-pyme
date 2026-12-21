-- CreateTable
CREATE TABLE "ejecuciones_job" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre" VARCHAR(60) NOT NULL,
    "inicio" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fin" TIMESTAMPTZ(3),
    "estado" VARCHAR(20) NOT NULL DEFAULT 'en_curso',
    "filas_afectadas" INTEGER NOT NULL DEFAULT 0,
    "detalle" VARCHAR(500),

    CONSTRAINT "ejecuciones_job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ejecuciones_job_nombre_inicio_idx" ON "ejecuciones_job"("nombre", "inicio");

-- Spec 4A-1 (decisión 2): estados posibles de una ejecución y cifras coherentes.
ALTER TABLE "ejecuciones_job"
  ADD CONSTRAINT "ejecuciones_job_estado_chk" CHECK ("estado" IN ('en_curso', 'ok', 'error')),
  ADD CONSTRAINT "ejecuciones_job_filas_chk" CHECK ("filas_afectadas" >= 0),
  ADD CONSTRAINT "ejecuciones_job_fechas_chk" CHECK ("fin" IS NULL OR "fin" >= "inicio");
