-- CreateTable
CREATE TABLE "planes" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(40) NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "precio_mensual_clp" INTEGER NOT NULL,
    "limite_productos" INTEGER,
    "reportes_avanzados" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "planes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre" VARCHAR(120) NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "telefono" VARCHAR(30),
    "rol" VARCHAR(30) NOT NULL DEFAULT 'admin_tienda',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "consentimiento_privacidad" BOOLEAN NOT NULL DEFAULT false,
    "consentimiento_fecha" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tiendas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "plan_id" INTEGER NOT NULL,
    "nombre" VARCHAR(140) NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "rubro" VARCHAR(80),
    "descripcion" TEXT,
    "logo_url" TEXT,
    "color_primario" VARCHAR(20),
    "color_secundario" VARCHAR(20),
    "estado_onboarding" VARCHAR(30) NOT NULL DEFAULT 'paso_1',
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tiendas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suscripciones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tienda_id" UUID NOT NULL,
    "plan_id" INTEGER NOT NULL,
    "estado" VARCHAR(30) NOT NULL DEFAULT 'activa',
    "fecha_inicio" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_fin" TIMESTAMPTZ(3),
    "renovacion_automatica" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suscripciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias" (
    "id" SERIAL NOT NULL,
    "tienda_id" UUID NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "descripcion" VARCHAR(255),

    CONSTRAINT "categorias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "productos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tienda_id" UUID NOT NULL,
    "categoria_id" INTEGER,
    "sku" VARCHAR(60),
    "nombre" VARCHAR(160) NOT NULL,
    "descripcion" TEXT,
    "precio_clp" INTEGER NOT NULL,
    "imagen_url" TEXT,
    "publicado" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "productos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventarios" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "producto_id" UUID NOT NULL,
    "stock_actual" INTEGER NOT NULL DEFAULT 0,
    "stock_minimo" INTEGER NOT NULL DEFAULT 0,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "inventarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_inventario" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "inventario_id" UUID NOT NULL,
    "tipo" VARCHAR(20) NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" VARCHAR(160),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_inventario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ventas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tienda_id" UUID NOT NULL,
    "codigo_orden" VARCHAR(40) NOT NULL,
    "cliente_nombre" VARCHAR(140) NOT NULL,
    "cliente_email" VARCHAR(150),
    "cliente_telefono" VARCHAR(30),
    "canal_origen" VARCHAR(40) NOT NULL,
    "subtotal_clp" INTEGER NOT NULL,
    "total_clp" INTEGER NOT NULL,
    "estado" VARCHAR(30) NOT NULL DEFAULT 'nuevo',
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "detalle_ventas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "venta_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precio_unitario_clp" INTEGER NOT NULL,
    "subtotal_clp" INTEGER NOT NULL,

    CONSTRAINT "detalle_ventas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "venta_id" UUID,
    "suscripcion_id" UUID,
    "pasarela" VARCHAR(30) NOT NULL,
    "referencia_externa" VARCHAR(120) NOT NULL,
    "monto_clp" INTEGER NOT NULL,
    "estado" VARCHAR(30) NOT NULL DEFAULT 'pendiente',
    "conciliado" BOOLEAN NOT NULL DEFAULT false,
    "fecha_pago" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets_soporte" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tienda_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "asunto" VARCHAR(160) NOT NULL,
    "descripcion" TEXT NOT NULL,
    "categoria" VARCHAR(40) NOT NULL,
    "estado" VARCHAR(30) NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tickets_soporte_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encuestas_nps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tienda_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "puntaje" INTEGER NOT NULL,
    "comentario" TEXT,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encuestas_nps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "familia_id" UUID NOT NULL,
    "expira_en" TIMESTAMPTZ(3) NOT NULL,
    "revocada_en" TIMESTAMPTZ(3),
    "user_agent" VARCHAR(255),
    "ip" VARCHAR(45),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "tienda_id" UUID,
    "accion" VARCHAR(60) NOT NULL,
    "entidad" VARCHAR(60) NOT NULL,
    "entidad_id" VARCHAR(60) NOT NULL,
    "valor_anterior" JSONB,
    "valor_nuevo" JSONB,
    "motivo" VARCHAR(255),
    "correlation_id" VARCHAR(64),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "planes_codigo_key" ON "planes"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "tiendas_usuario_id_key" ON "tiendas"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "tiendas_slug_key" ON "tiendas"("slug");

-- CreateIndex
CREATE INDEX "tiendas_plan_id_idx" ON "tiendas"("plan_id");

-- CreateIndex
CREATE INDEX "suscripciones_tienda_id_estado_idx" ON "suscripciones"("tienda_id", "estado");

-- CreateIndex
CREATE INDEX "suscripciones_plan_id_idx" ON "suscripciones"("plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_tienda_id_nombre_key" ON "categorias"("tienda_id", "nombre");

-- CreateIndex
CREATE INDEX "productos_tienda_id_publicado_idx" ON "productos"("tienda_id", "publicado");

-- CreateIndex
CREATE INDEX "productos_categoria_id_idx" ON "productos"("categoria_id");

-- CreateIndex
CREATE UNIQUE INDEX "productos_tienda_id_sku_key" ON "productos"("tienda_id", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "inventarios_producto_id_key" ON "inventarios"("producto_id");

-- CreateIndex
CREATE INDEX "movimientos_inventario_inventario_id_creado_en_idx" ON "movimientos_inventario"("inventario_id", "creado_en");

-- CreateIndex
CREATE INDEX "ventas_tienda_id_estado_idx" ON "ventas"("tienda_id", "estado");

-- CreateIndex
CREATE INDEX "ventas_tienda_id_creado_en_idx" ON "ventas"("tienda_id", "creado_en");

-- CreateIndex
CREATE UNIQUE INDEX "ventas_tienda_id_codigo_orden_key" ON "ventas"("tienda_id", "codigo_orden");

-- CreateIndex
CREATE INDEX "detalle_ventas_venta_id_idx" ON "detalle_ventas"("venta_id");

-- CreateIndex
CREATE INDEX "detalle_ventas_producto_id_idx" ON "detalle_ventas"("producto_id");

-- CreateIndex
CREATE INDEX "pagos_venta_id_idx" ON "pagos"("venta_id");

-- CreateIndex
CREATE INDEX "pagos_suscripcion_id_idx" ON "pagos"("suscripcion_id");

-- CreateIndex
CREATE UNIQUE INDEX "pagos_pasarela_referencia_externa_key" ON "pagos"("pasarela", "referencia_externa");

-- CreateIndex
CREATE INDEX "tickets_soporte_tienda_id_estado_idx" ON "tickets_soporte"("tienda_id", "estado");

-- CreateIndex
CREATE INDEX "tickets_soporte_usuario_id_idx" ON "tickets_soporte"("usuario_id");

-- CreateIndex
CREATE INDEX "encuestas_nps_tienda_id_idx" ON "encuestas_nps"("tienda_id");

-- CreateIndex
CREATE INDEX "encuestas_nps_usuario_id_idx" ON "encuestas_nps"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "sesiones_token_hash_key" ON "sesiones"("token_hash");

-- CreateIndex
CREATE INDEX "sesiones_usuario_id_idx" ON "sesiones"("usuario_id");

-- CreateIndex
CREATE INDEX "sesiones_familia_id_idx" ON "sesiones"("familia_id");

-- CreateIndex
CREATE INDEX "auditoria_tienda_id_creado_en_idx" ON "auditoria"("tienda_id", "creado_en");

-- CreateIndex
CREATE INDEX "auditoria_entidad_entidad_id_idx" ON "auditoria"("entidad", "entidad_id");

-- CreateIndex
CREATE INDEX "auditoria_actor_id_idx" ON "auditoria"("actor_id");

-- AddForeignKey
ALTER TABLE "tiendas" ADD CONSTRAINT "tiendas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tiendas" ADD CONSTRAINT "tiendas_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suscripciones" ADD CONSTRAINT "suscripciones_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productos" ADD CONSTRAINT "productos_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productos" ADD CONSTRAINT "productos_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "categorias"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventarios" ADD CONSTRAINT "inventarios_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_inventario" ADD CONSTRAINT "movimientos_inventario_inventario_id_fkey" FOREIGN KEY ("inventario_id") REFERENCES "inventarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ventas" ADD CONSTRAINT "ventas_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_ventas" ADD CONSTRAINT "detalle_ventas_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalle_ventas" ADD CONSTRAINT "detalle_ventas_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_suscripcion_id_fkey" FOREIGN KEY ("suscripcion_id") REFERENCES "suscripciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets_soporte" ADD CONSTRAINT "tickets_soporte_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets_soporte" ADD CONSTRAINT "tickets_soporte_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encuestas_nps" ADD CONSTRAINT "encuestas_nps_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encuestas_nps" ADD CONSTRAINT "encuestas_nps_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_tienda_id_fkey" FOREIGN KEY ("tienda_id") REFERENCES "tiendas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Restricciones de integridad (spec 0B-1, decisión 3a). Prisma no modela CHECK:
-- se mantienen aquí y en futuras migraciones. Segunda línea de defensa de las RB-xx.
-- ---------------------------------------------------------------------------

-- planes · RB-02 / RB-01 (null = sin límite, decisión 4a)
ALTER TABLE "planes"
  ADD CONSTRAINT "planes_precio_chk" CHECK ("precio_mensual_clp" >= 0),
  ADD CONSTRAINT "planes_limite_chk" CHECK ("limite_productos" IS NULL OR "limite_productos" > 0);

-- usuarios · roles (D-10), correo normalizado y RB-08 (sin consentimiento no hay cuenta de tienda)
ALTER TABLE "usuarios"
  ADD CONSTRAINT "usuarios_rol_chk" CHECK ("rol" IN ('admin_tienda', 'admin_plataforma')),
  ADD CONSTRAINT "usuarios_email_minusculas_chk" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "usuarios_consentimiento_chk" CHECK (
    "rol" <> 'admin_tienda' OR ("consentimiento_privacidad" AND "consentimiento_fecha" IS NOT NULL)
  );

-- tiendas · RB-06 (slug en minúsculas con guiones) y pasos del onboarding (RB-05, D-22)
ALTER TABLE "tiendas"
  ADD CONSTRAINT "tiendas_slug_formato_chk" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD CONSTRAINT "tiendas_onboarding_chk" CHECK (
    "estado_onboarding" IN ('paso_1', 'paso_2', 'paso_3', 'paso_4', 'completo')
  );

-- suscripciones
ALTER TABLE "suscripciones"
  ADD CONSTRAINT "suscripciones_estado_chk" CHECK ("estado" IN ('activa', 'vencida', 'cancelada')),
  ADD CONSTRAINT "suscripciones_fechas_chk" CHECK ("fecha_fin" IS NULL OR "fecha_fin" >= "fecha_inicio");

-- productos · RB-07
ALTER TABLE "productos"
  ADD CONSTRAINT "productos_precio_chk" CHECK ("precio_clp" >= 0);

-- inventarios · RB-03
ALTER TABLE "inventarios"
  ADD CONSTRAINT "inventarios_stock_actual_chk" CHECK ("stock_actual" >= 0),
  ADD CONSTRAINT "inventarios_stock_minimo_chk" CHECK ("stock_minimo" >= 0);

-- movimientos_inventario · entradas y salidas positivas; el ajuste puede ser +/- pero no 0
ALTER TABLE "movimientos_inventario"
  ADD CONSTRAINT "movimientos_tipo_cantidad_chk" CHECK (
    ("tipo" IN ('entrada', 'salida') AND "cantidad" > 0) OR ("tipo" = 'ajuste' AND "cantidad" <> 0)
  );

-- ventas (pedidos) · RB-04 y RB-07
ALTER TABLE "ventas"
  ADD CONSTRAINT "ventas_estado_chk" CHECK (
    "estado" IN ('nuevo', 'en_preparacion', 'despachado', 'entregado', 'cancelado')
  ),
  ADD CONSTRAINT "ventas_montos_chk" CHECK ("subtotal_clp" >= 0 AND "total_clp" >= 0);

-- detalle_ventas · RB-07
ALTER TABLE "detalle_ventas"
  ADD CONSTRAINT "detalle_cantidad_chk" CHECK ("cantidad" > 0),
  ADD CONSTRAINT "detalle_precio_chk" CHECK ("precio_unitario_clp" >= 0),
  ADD CONSTRAINT "detalle_subtotal_chk" CHECK ("subtotal_clp" = "cantidad" * "precio_unitario_clp");

-- pagos · D-11 (al menos un destino), pasarelas y estados
ALTER TABLE "pagos"
  ADD CONSTRAINT "pagos_destino_chk" CHECK (num_nonnulls("venta_id", "suscripcion_id") >= 1),
  ADD CONSTRAINT "pagos_pasarela_chk" CHECK ("pasarela" IN ('webpay', 'mercadopago')),
  ADD CONSTRAINT "pagos_estado_chk" CHECK ("estado" IN ('pendiente', 'aprobado', 'rechazado')),
  ADD CONSTRAINT "pagos_monto_chk" CHECK ("monto_clp" >= 0);

-- encuestas_nps
ALTER TABLE "encuestas_nps"
  ADD CONSTRAINT "encuestas_puntaje_chk" CHECK ("puntaje" BETWEEN 0 AND 10);

-- sesiones
ALTER TABLE "sesiones"
  ADD CONSTRAINT "sesiones_expiracion_chk" CHECK ("expira_en" > "creado_en");

-- ---------------------------------------------------------------------------
-- Datos base obligatorios (no demo): planes (RB-01, RB-02, D-07, D-08, decisión 4a)
-- ---------------------------------------------------------------------------
INSERT INTO "planes" ("codigo", "nombre", "precio_mensual_clp", "limite_productos", "reportes_avanzados", "activo") VALUES
  ('gratuito', 'Plan Gratuito', 0, 100, false, true),
  ('emprendedor', 'Plan Emprendedor', 9990, NULL, true, true);
