# Sprint 04 · Iteración 4B-1 — Pago de la suscripción con WebPay Plus y conciliación
**Estado:** ✅ Spec aprobada (2026-12-21, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #44 · **Rama:** `pedro/4b-1-webpay-suscripcion`, creada desde `main` después del merge de 4A-1 (PR #43)
**Referencias:** RB-02 (Plan Emprendedor a $9.990 CLP/mes) · D-11 (las pasarelas cobran solo la suscripción) · 4A-1 (`PlansService`, `ejecuciones_job`, "Mi plan") · `docs/STACK_TECNOLOGICO.md` §5 (flujo de datos: la pasarela notifica al backend, que concilia de forma idempotente) y §8 (`WEBPAY_*`) · `.cursorrules` §8 (auditoría)
---

## Objetivo
Que el emprendedor **contrate o renueve el Plan Emprendedor desde "Mi plan"** y lo pague con **WebPay Plus en el ambiente de integración de Transbank**, donde se paga con tarjetas de prueba y no se mueve dinero real. Al aprobarse el pago, el plan se activa o se extiende solo; si el retorno de Transbank se pierde, la conciliación lo cierra después.

## Historias de usuario (por rol)
- **Como emprendedor/a en el plan gratuito**, quiero pagar el Plan Emprendedor por 1, 3, 6 o 12 meses con WebPay y tenerlo activo apenas pago.
- **Como emprendedor/a con el Plan Emprendedor**, quiero renovarlo antes de que venza sin perder los días que me quedan.
- **Como emprendedor/a**, quiero saber si mi pago se aprobó, se rechazó o lo anulé, y ver mis pagos anteriores.
- **Como plataforma**, queremos que ningún pago aprobado quede sin su plan aunque el navegador no vuelva desde Transbank.

## Alcance
**Backend** (módulo nuevo `payments`, por capas, como lo nombra `STACK_TECNOLOGICO.md`).
1. **Pasarela** (decisión 6):
   - interfaz `PaymentGateway` con `create`, `commit` y `status`;
   - `TransbankGateway` usa `transbank-sdk` 6.x (`WebpayPlus.Transaction`);
   - `FakeWebpayGateway` existe solo con `NODE_ENV=test`, para las pruebas y las E2E, y sirve un formulario simulado con "Pagar" y "Anular" que vuelve al retorno igual que Transbank;
   - el backend no arranca con la pasarela simulada fuera de `NODE_ENV=test`.
2. **Configuración:**
   - `WEBPAY_ENV` acepta solo `integration` en esta iteración. `WEBPAY_COMMERCE_CODE` y `WEBPAY_API_KEY` toman por defecto las credenciales públicas de integración que publica Transbank (`IntegrationCommerceCodes.WEBPAY_PLUS`, `IntegrationApiKeys.WEBPAY`).
   - `API_PUBLIC_URL` es la URL pública del backend para el retorno; por defecto `APP_ORIGIN`, que en desarrollo pasa por el proxy de Vite. Producción la define en 5B-1.
3. **Migración de `pagos`** (decisión 2):
   - **Columnas nuevas:**
     - `tienda_id` (FK `tiendas`), `plan_id` (FK `planes`) y `meses` (1 a 12);
     - `orden_compra` (única, hasta 26 caracteres, como exige Transbank) y `creado_por` (FK `usuarios`);
     - `codigo_autorizacion`, `ultimos_digitos` (los 4 de la tarjeta que informa Transbank), `codigo_respuesta`, `detalle` (máx. 500, mensaje técnico sin datos personales) y `actualizado_en`.
   - **Estado:** se agrega `anulado` (pendiente, aprobado, rechazado, anulado).
   - **Destino:** el check pasa a exigir una tienda o una venta (`venta_id` sigue reservado para una fase posterior, D-11). `suscripcion_id` se completa cuando el pago se aprueba.
   - `referencia_externa` guarda el token de Transbank, y el único existente (`pasarela`, `referencia_externa`) da la idempotencia.
4. **`POST /api/v1/payments/webpay`** (sesión, rol `admin_tienda`, siempre la tienda de la sesión), cuerpo `{ months }`:
   - **Validaciones:** meses en 1, 3, 6 o 12 (decisión 1), o 422 "Elige 1, 3, 6 o 12 meses."; sin tienda, 409.
   - **Monto:** `monthlyPriceClp` del Plan Emprendedor en la base × meses. Nunca viene del navegador.
   - **Transacción en Transbank:**
     - crea la transacción con la orden de compra, la tienda como sesión y el retorno `API_PUBLIC_URL/api/v1/payments/webpay/return`;
     - si responde, guarda el pago `pendiente` y lo audita (`payment.create`);
     - si falla, responde 502 "No pudimos conectar con WebPay. Intenta de nuevo en unos minutos." y no guarda nada.
   - **Respuesta:** `{ url, token }` para enviar el formulario a WebPay.
5. **Retorno `GET` y `POST /api/v1/payments/webpay/return`** (decisión 3), público porque llega el navegador desde Transbank:
   - **Resultados según lo que manda Transbank:**
     - solo `token_ws`: confirma (`commit`). Es **aprobado** si el estado es `AUTHORIZED`, el código de respuesta es 0 y el monto y la orden de compra coinciden con el pago; si no, **rechazado**.
     - `TBK_TOKEN` (la persona anuló en el formulario) o solo `TBK_ORDEN_COMPRA` (se acabó el tiempo): **anulado**.
     - `token_ws` junto con `TBK_TOKEN` (error en el formulario): **rechazado**.
   - **Aprobado:** en la misma transacción, `PlansService.activate` activa o extiende el Plan Emprendedor por los meses pagados, con actor = quien creó el pago y motivo "Pago WebPay aprobado". Además completa `suscripcion_id` y `conciliado`.
   - **Idempotencia:**
     - el pago se bloquea (`FOR UPDATE`) mientras se confirma, para que un doble retorno y la conciliación no lo confirmen dos veces;
     - un pago que ya no está pendiente no se vuelve a confirmar y solo redirige con su estado.
   - **Fallas:**
     - si `commit` falla por red o por Transbank, el pago sigue pendiente y la conciliación lo cierra;
     - un token desconocido redirige con error.
   - **Redirección:** siempre a `APP_ORIGIN/cuenta?pago=aprobado|rechazado|anulado|pendiente|error#mi-plan`.
   - **Auditoría:** cada cambio de estado queda como `payment.update` (estado anterior y nuevo, sin datos de tarjeta salvo los 4 últimos dígitos).
6. **`GET /api/v1/payments`** (sesión, `admin_tienda`): los 20 pagos más recientes de la tienda de la sesión. Cada uno trae fecha, meses, monto, estado y los 4 últimos dígitos.
7. **Conciliación** (decisión 4), con el comando `npm run job:payments` y el `runJob` de 4A-1 (queda en `ejecuciones_job`):
   - toma los pagos de WebPay `pendiente` con más de 10 minutos y consulta su estado (`status`):
     - `AUTHORIZED` con código 0: **aprobado** y activa el plan, igual que en el retorno;
     - `INITIALIZED` (nunca se completó): **anulado**;
     - otro estado: **rechazado**;
   - si Transbank no responde por un pago, ese pago sigue pendiente y el job continúa con los demás; correrlo de nuevo no cambia lo ya cerrado.
   - En producción lo corre el cron de Railway (5B-1); en desarrollo, a mano.
8. **Swagger:** etiqueta `payments` con los 3 endpoints y sus esquemas; el retorno se documenta como redirección 303.
9. **Dependencia:** `transbank-sdk` 6.x (ya definido en `STACK_TECNOLOGICO.md`).

**Frontend**
10. **Pagar en "Mi plan"** (`features/payments`):
    - **Dónde aparece:** en el plan gratuito ("Contratar el Plan Emprendedor") y en el Emprendedor con fecha de término ("Renovar"). No aparece en el Emprendedor sin término (la demo).
    - **Meses:** 1, 3, 6 o 12, con el total ("$29.970 por 3 meses").
    - **Pago:** "Pagar con WebPay" crea el pago y envía el formulario a WebPay (POST con `token_ws`), con su estado de carga y el error 502 visible.
    - **Ambiente de prueba:** una nota dice "Ambiente de prueba de Transbank: no se cobra dinero real."
11. **Resultado del pago:**
    - al volver, `/cuenta?pago=…` muestra un mensaje:
      - aprobado: "¡Listo! Tu Plan Emprendedor quedó activo hasta el …";
      - rechazado: "Tu pago fue rechazado. No se hizo ningún cobro; puedes intentarlo de nuevo.";
      - anulado: "Anulaste el pago. No se hizo ningún cobro.";
      - pendiente: "Estamos confirmando tu pago con WebPay. Revisa en unos minutos.";
      - error: "No pudimos confirmar tu pago. Si se hizo el cobro, lo revisaremos y activaremos tu plan.";
    - después la URL se limpia y se recargan el plan, los avisos y los pagos.
12. **"Tus pagos":** en "Mi plan", la lista con fecha, meses, monto, estado y "Tarjeta terminada en 6623", cuando la tienda tiene pagos.
13. **Avisos de plan** (decisión 5): "Mejorar plan" (catálogo e Inicio) y "Conocer el plan" (Reportes) mantienen sus beneficios y el precio. El texto "muy pronto" se reemplaza por el botón "Ver mi plan", que lleva a `/cuenta#mi-plan`.

## Seguridad y privacidad
- **Sin datos de tarjeta:** el formulario de pago es de Transbank (PCI DSS). Solo se guardan el token, la orden de compra, el código de autorización, el de respuesta y los 4 últimos dígitos que informa Transbank.
- **El servidor manda:**
  - el monto sale del plan en la base;
  - el retorno no confía en nada de la URL salvo el token, y el resultado sale del `commit` o del `status` de Transbank;
  - un retorno falso solo puede pedir confirmar un token que Transbank rechaza.
- **Aislamiento:** crear y listar pagos usa siempre la tienda de la sesión; no hay ids en la URL.
- **Secretos:** las credenciales de integración son públicas, pero igual se leen del entorno; el frontend nunca las ve (STACK §5).
- **Auditoría** (`.cursorrules` §8): creación y cambios de estado de cada pago, y el cambio de plan que provocan.
- **Logs:** con el id del pago y el estado, sin el token completo ni datos personales.

## Criterios de aceptación
1. `POST /payments/webpay` calcula el monto en el servidor ($9.990 × meses), acepta solo 1, 3, 6 o 12 meses, responde 409 sin tienda y 502 si Transbank falla, y guarda el pago pendiente con su auditoría.
2. El retorno con un pago autorizado deja el pago aprobado y el Plan Emprendedor activo o extendido por los meses pagados, en una transacción y con auditoría. Un segundo retorno con el mismo token no confirma de nuevo ni extiende dos veces.
3. El retorno anulado, rechazado, por tiempo agotado o con monto distinto no cambia el plan y deja el pago en su estado; con un token desconocido redirige con error.
4. `npm run job:payments` cierra los pendientes con más de 10 minutos según el estado en Transbank (aprobado activa el plan), registra la ejecución en `ejecuciones_job` y es idempotente; si Transbank falla con un pago, sigue con los demás.
5. "Mi plan" permite contratar o renovar por 1, 3, 6 o 12 meses con el total correcto, muestra el resultado del pago al volver y la lista de pagos. Los avisos de plan llevan a "Mi plan".
6. En vivo, con el ambiente de integración real de Transbank, un pago con la tarjeta de prueba aprobada activa el plan y uno anulado no lo cambia.
7. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y `npm audit --omit=dev` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/4B-1/`;
   - CI en verde.

## Plan de pruebas
- **Unitarias (backend):** monto por meses, orden de compra (largo y unicidad), y cómo se interpreta cada combinación del retorno y cada respuesta de `commit` y `status`.
- **Integración (backend), contra PostgreSQL real y con la pasarela simulada:**
  - crear un pago: monto, meses inválidos, sin tienda, falla de la pasarela;
  - retorno aprobado (activa y luego extiende), rechazado, anulado, por tiempo agotado, monto distinto, token desconocido, doble retorno y `commit` que falla;
  - lista aislada por tienda;
  - conciliación en sus tres resultados, falla de un pago e idempotencia;
  - la migración y sus checks;
  - rutas en el OpenAPI.
- **Unitarias (frontend):** total por meses, mensajes de resultado, la sección de pago en sus estados y la lista de pagos.
- **E2E** contra la API real con la pasarela simulada:
  - contratar desde el plan gratuito y volver con el plan activo;
  - anular y volver sin cambios;
  - renovar con el plan por vencer;
  - los avisos de "Mejorar plan" que llevan a "Mi plan";
  - axe y capturas a 1920, 1440 y 390 px.
- **En vivo,** contra el ambiente de integración real de Transbank, con Playwright y la tarjeta de prueba:
  - un pago aprobado activa el plan;
  - un pago anulado no lo cambia;
  - la conciliación corrida a mano no deja nada pendiente;
  - consola sin errores ni warnings.

## Fuera de alcance
- Mercado Pago (4C-1).
- Producción de Transbank (código de comercio propio y certificación), boletas o facturas, reembolsos y anulaciones desde la app.
- Renovación automática o cobro recurrente (Oneclick).
- Bandeja de pagos para `admin_plataforma` (4D-1).
- Cobrar los pedidos de la vitrina (D-11).

## Decisiones tomadas al aprobar
1. Se paga por 1, 3, 6 o 12 meses, con un monto de $9.990 × meses.
2. `pagos` suma tienda, plan, meses, orden de compra y el estado `anulado`; `suscripcion_id` se completa al aprobarse, y el check exige una tienda o una venta.
3. Transbank vuelve al backend, que confirma el pago y redirige a `/cuenta`; el frontend nunca confirma pagos.
4. `npm run job:payments` concilia los pendientes de más de 10 minutos consultando su estado en Transbank, con registro en `ejecuciones_job`.
5. "Mejorar plan" y "Conocer el plan" llevan a "Mi plan", donde está el pago; se quitan los textos "muy pronto".
6. Las E2E usan la pasarela simulada, que existe solo con `NODE_ENV=test`; el ambiente real de integración se verifica en vivo.

## Resultado
Implementada en la rama `pedro/4b-1-webpay-suscripcion` (2026-12-21) y revisada manualmente por Pedro (2026-12-21). Mergeada en `main` (PR #45).

**Backend**
- **Migración `20261221120000_pagos_webpay`** (decisión 2):
  - `pagos` suma tienda, plan, meses, orden de compra única, quién lo inició, código de autorización, 4 últimos dígitos, código de respuesta, detalle técnico y `actualizado_en`;
  - checks: destino (tienda o venta), estado con `anulado`, meses 1/3/6/12, datos completos de un pago de suscripción y 4 dígitos.
- **Módulo `payments`:**
  - `payments.rules.ts`: monto por meses, orden de compra `DTP…` de 26 caracteres como máximo, lectura del retorno (`token_ws`, `TBK_TOKEN`, ambos o ninguno) y cuándo un `commit` o un `status` cuenta como aprobado (AUTHORIZED, código 0, mismo monto y misma orden);
  - `webpay-gateway.ts`: interfaz `WebpayGateway` y la implementación con `transbank-sdk` (credenciales de integración si no hay otras);
  - `fake-webpay.ts`: la pasarela simulada y su formulario ("Pagar", "Rechazar el pago", "Anular"), que solo existe con `NODE_ENV=test` (decisión 6);
  - `PaymentsService`: crea el pago con el monto del plan en la BD (502 si Transbank falla, sin dejar nada guardado); el retorno bloquea el pago (`FOR UPDATE`), confirma una sola vez y, si se aprueba, activa o extiende el plan con `PlansService.activateWith` en la misma transacción, con auditoría `payment.create` / `payment.update`;
  - rutas: `POST /api/v1/payments/webpay`, `GET /api/v1/payments` y el retorno público `GET`/`POST /api/v1/payments/webpay/return`, que redirige (303) a `/cuenta?pago=<resultado>#mi-plan` (decisión 3);
  - Swagger: etiqueta `payments` con sus esquemas.
- **Conciliación** (decisión 4): `npm run job:payments` (`conciliar-pagos`) consulta `status` en Transbank para los pendientes de más de 10 minutos, queda en `ejecuciones_job` y sigue con los demás si uno falla.
- **Configuración:** `API_PUBLIC_URL` (vacía = `APP_ORIGIN`), `WEBPAY_COMMERCE_CODE` y `WEBPAY_API_KEY` (las dos o ninguna).

**Frontend**
- **`features/payments`:**
  - "Contratar" o "Renovar tu Plan Emprendedor" en "Mi plan": meses como radios, total en vivo ("$29.970 por 3 meses") y "Pagar con WebPay", que envía el token a Transbank con un formulario POST;
  - el aviso del resultado al volver (aprobado, rechazado, anulado, pendiente o error), que se quita de la URL y se puede cerrar;
  - "Tus pagos", con estado y "Tarjeta terminada en 6623".
- **Avisos de plan** (decisión 5): "Mejorar plan" y "Conocer el plan" dicen "Contrátalo desde Mi plan y paga con WebPay" y llevan con "Ver mi plan" a `/cuenta#mi-plan`; ya no hay textos "muy pronto".

**Ajustes al implementar**
- **Router:** el scroll y el foco a `#mi-plan` esperan a que la sección exista (`waitForElement`), porque "Mi plan" carga después de la navegación y Vue Router avisaba que no encontraba el ancla.
- **Transacción del retorno:** tiene un tiempo máximo de 30 s, porque el `commit` con Transbank ocurre dentro de ella.
- **E2E:** escenario `pago-renovar` (Emprendedor con 2 días por delante) para renovar sin afectar las pruebas de 4A-1.

**Verificación**
- **Backend:** lint, typecheck, build y `npm audit --omit=dev` limpios. **367 pruebas**, entre ellas `payments-rules.test.ts` (14), `payments.test.ts` (18: crear, cada tipo de retorno, doble retorno en paralelo, lista aislada por tienda, conciliación, falla de un pago y la pasarela simulada solo en test) y los checks de la migración.
- **Frontend:** lint (solo los 5 avisos que ya existían en pruebas de `app/`), typecheck, build y audit limpios. **415 pruebas unitarias**.
- **E2E:** **125 en verde** con la consola limpia; `payments.spec.ts` cubre contratar, anular, rechazar, renovar, los avisos que llevan a "Mi plan" y axe a 1920, 1440 y 390 px. Capturas en `docs/capturas/4B-1/`.
- **En vivo** con Playwright, contra el ambiente de integración real de Transbank:
  - pago de 3 meses ($29.970) con la tarjeta de prueba: plan activo hasta el 21 de marzo de 2027 y "Tarjeta terminada en 6623 · Aprobado";
  - pago anulado con "Anular compra y volver": aviso "Anulaste el pago" y el plan sin cambios;
  - `npm run job:payments`: terminó en `ok` sin pagos pendientes;
  - 390 px sin scroll horizontal; consola sin errores ni warnings.
