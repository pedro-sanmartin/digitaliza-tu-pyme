# Sprint 04 · Iteración 4C-1 — Pago de la suscripción con Mercado Pago (sandbox) y webhook firmado
**Estado:** ✅ Spec aprobada (2026-12-21, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #46 · **Rama:** `pedro/4c-1-mercadopago-suscripcion`, creada desde `main` después del merge de 4B-1 (PR #45)
**Referencias:** RB-02 (Plan Emprendedor a $9.990 CLP/mes) · D-03 (sin dinero real) · D-11 (las pasarelas cobran solo la suscripción) · 4B-1 (módulo `payments`, "Mi plan", `job:payments`) · `docs/STACK_TECNOLOGICO.md` §5 (webhook firmado de Mercado Pago, conciliación idempotente) y §8 (`MERCADOPAGO_*`)
---

## Objetivo
Que el emprendedor pueda pagar el Plan Emprendedor desde "Mi plan" **también con Mercado Pago Checkout Pro**, con los mismos meses y el mismo total que con WebPay. Al aprobarse el pago, el plan se activa o se extiende una sola vez. La confirmación puede llegar por el retorno, por el webhook firmado o por la conciliación.

**Indicación de Pedro (2026-12-21):** todo se hace de forma automatizada y basta con una **demo funcional**: lo que no sea posible sin su intervención queda como demo. Por eso, sin credenciales de prueba de Mercado Pago, la app usa una **pasarela de demostración** propia. Con `MERCADOPAGO_ACCESS_TOKEN` usa el sandbox real sin cambiar el código.

## Historias de usuario (por rol)
- **Como emprendedor/a**, quiero pagar el Plan Emprendedor con Mercado Pago si no uso WebPay.
- **Como emprendedor/a**, quiero ver en "Tus pagos" con qué medio pagué.
- **Como plataforma**, queremos que un pago aprobado active el plan aunque el navegador no vuelva, y que un aviso repetido o falsificado no lo active dos veces.

## Alcance
**Backend** (módulo `payments`)
1. **Pasarela de Mercado Pago:**
   - interfaz `MercadoPagoGateway` con `createPreference`, `getPayment` y `searchByReference`;
   - `MercadoPagoSdkGateway` usa el SDK `mercadopago` 3.x (`Preference`, `Payment`) cuando existe `MERCADOPAGO_ACCESS_TOKEN`; con un token `TEST-…` usa el `sandbox_init_point`;
   - `DemoMercadoPagoGateway` se usa cuando no hay token: guarda las preferencias en memoria y sirve una página "Mercado Pago (demostración)" con "Pagar", "Rechazar el pago" y "Volver sin pagar", que vuelve al retorno con los mismos parámetros que Mercado Pago (`payment_id`, `status`, `external_reference`, `preference_id`).
   - La página de demostración tiene su propia CSP (`style-src 'self'`) y una hoja de estilos servida por la API.
2. **`POST /api/v1/payments/mercadopago`** (sesión, `admin_tienda`), cuerpo `{ months }`:
   - el monto y las validaciones son los de WebPay (1, 3, 6 o 12 meses, 409 sin tienda);
   - crea la preferencia (un ítem en CLP, `external_reference` = orden de compra `DTP…`, `back_urls` al retorno, `notification_url` al webhook si la URL pública es `https`);
   - 502 si Mercado Pago falla, sin guardar nada;
   - guarda el pago `pendiente` (`pasarela = 'mercadopago'`, `referencia_externa` = id de la preferencia) con su auditoría `payment.create`;
   - responde `{ url }`.
3. **Retorno `GET /api/v1/payments/mercadopago/return`** (público):
   - con `payment_id`, consulta el pago en Mercado Pago y lo aplica;
   - sin `payment_id` (volvió sin pagar), deja el pago `anulado`;
   - redirige (303) a `/cuenta?pago=<resultado>#mi-plan`; nunca confía en el `status` de la URL.
4. **Webhook `POST /api/v1/payments/mercadopago/webhook`** (público):
   - verifica `x-signature` (`ts=…,v1=…`) con HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` y `MERCADOPAGO_WEBHOOK_SECRET`, en tiempo constante;
   - firma ausente o inválida, o sin secreto configurado → 401;
   - solo procesa `type = payment`: consulta el pago en Mercado Pago y lo aplica; responde 200 también cuando no hay nada que hacer, para que Mercado Pago no reintente.
5. **Aplicar un pago de Mercado Pago** (retorno, webhook y conciliación comparten la regla):
   - se bloquea el pago por su orden de compra (`FOR UPDATE`);
   - `approved` con el mismo monto → `aprobado` y el plan se activa o extiende en la misma transacción (`PlansService.activateWith`);
   - `rejected` → `rechazado`; `cancelled` → `anulado`; `pending` o `in_process` → sigue `pendiente`;
   - un pago `aprobado` no cambia más (idempotencia); uno rechazado o anulado sí puede pasar a aprobado, porque en Checkout Pro se puede reintentar con otra tarjeta;
   - se guarda el id del pago en Mercado Pago, los 4 últimos dígitos y el detalle, con auditoría `payment.update`.
6. **Migración:** columna `id_pago_pasarela` (hasta 40 caracteres), única junto con `pasarela`.
7. **Conciliación:** `npm run job:payments` también revisa los pendientes de Mercado Pago con más de 10 minutos, buscándolos por `external_reference`. Si hay uno aprobado se aplica; si solo hay rechazados queda `rechazado`; si no hay ninguno queda `anulado`.
8. **`GET /api/v1/payments`:** cada pago trae además `gateway` (`webpay` o `mercadopago`).
9. **Swagger:** los 3 endpoints nuevos y el campo `gateway`.

**Frontend** (`features/payments`)
10. **"Mi plan":** bajo el total, "Pagar con WebPay" y "Pagar con Mercado Pago"; este último lleva a la URL que entrega la API. Si Mercado Pago no responde: "No pudimos conectar con Mercado Pago. Intenta de nuevo en unos minutos."
11. **"Tus pagos":** cada pago muestra su medio ("WebPay · Tarjeta terminada en 6623", "Mercado Pago").

## Seguridad y privacidad
- El monto sale siempre del plan en la base de datos; el resultado sale siempre de la API de Mercado Pago, nunca de la URL ni del cuerpo del webhook.
- Webhook con firma verificada en tiempo constante; sin secreto configurado, no se procesa nada.
- El *access token* vive solo en `backend/.env` y no se registra en logs ni en errores.
- No se guardan datos de tarjeta: solo los 4 últimos dígitos.
- La pasarela de demostración no mueve dinero y lo dice en su página. Es equivalente a pagar en el ambiente de prueba de WebPay.

## Criterios de aceptación
1. `POST /payments/mercadopago` calcula el monto en el servidor, valida los meses, responde 409 sin tienda y 502 si Mercado Pago falla, y guarda el pago pendiente con su auditoría.
2. El retorno con un pago aprobado deja el pago aprobado y el plan activo o extendido una sola vez. El retorno sin `payment_id` lo deja anulado; uno rechazado lo deja rechazado.
3. El webhook rechaza (401) una firma ausente, inválida o de otro `data.id`; con firma válida aplica el pago, y repetirlo no extiende el plan dos veces.
4. `npm run job:payments` cierra los pendientes de Mercado Pago según la búsqueda por `external_reference` y sigue con los demás si uno falla.
5. En "Mi plan" se puede pagar con Mercado Pago (demostración) de punta a punta, y "Tus pagos" muestra el medio de cada pago.
6. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y `npm audit --omit=dev` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/4C-1/`;
   - verificación en vivo con Playwright sin errores ni warnings;
   - CI en verde.

## Plan de pruebas
- **Unitarias (backend):** firma del webhook (válida, inválida, sin `ts`, otro id, otro secreto) y regla de aplicar un pago según su estado y monto.
- **Integración (backend), contra PostgreSQL real y con la pasarela de demostración:** crear (monto, meses, sin tienda, falla); retorno aprobado, rechazado y sin pago; webhook con firma válida, inválida y repetido; rechazado y luego aprobado; conciliación; lista con `gateway`; migración; OpenAPI.
- **Unitarias (frontend):** el botón de Mercado Pago, su error y el medio en "Tus pagos".
- **E2E:** pagar con Mercado Pago (demostración) desde el plan gratuito, volver sin pagar, y axe con capturas a 1920, 1440 y 390 px.
- **En vivo:** el mismo recorrido con Playwright en los servidores de desarrollo.

## Fuera de alcance
- Sandbox real verificado en vivo (no hay credenciales de prueba; queda listo para cuando se configuren).
- Webhook real de Mercado Pago llegando a la app local (necesita una URL pública; se revisa en 5B-1).
- Cobro recurrente (suscripciones de Mercado Pago), reembolsos y cobrar los pedidos de la vitrina (D-11).

## Decisiones tomadas al aprobar
1. **Credenciales:** Pedro no entrega credenciales. Sin `MERCADOPAGO_ACCESS_TOKEN` se usa la pasarela de demostración; con el token, el sandbox real.
2. **Webhook:** se prueba con avisos firmados en las pruebas; en local no hay URL pública.
3. **Datos:** la misma tabla `pagos`, con la columna `id_pago_pasarela` única por pasarela.
4. **Pantalla:** los dos botones bajo el mismo total.
5. **Pruebas:** con la pasarela de demostración en integración y E2E.

## Resultado
Implementada en la rama `pedro/4c-1-mercadopago-suscripcion` (2026-12-21) y revisada por Pedro (2026-12-21). Mergeada en `main` (PR #47).

**Backend**
- **Migración `20261221160000_pagos_mercadopago`:** columna `id_pago_pasarela` con índice único `(pasarela, id_pago_pasarela)`.
- **Lo común de las dos pasarelas** (`payments.shared.ts`): cotizar el plan, guardar el pago pendiente con su auditoría y cerrar un pago activando el plan en la misma transacción. El motivo de la auditoría dice la fuente y el medio, por ejemplo "Webhook de Mercado Pago". WebPay pasó a usarlo sin cambiar su comportamiento.
- **Mercado Pago:**
  - `mercadopago.rules.ts`: qué significa cada estado, cuándo un resultado puede cambiar el pago, la decisión de la conciliación y la firma del webhook (`ts`/`v1`, HMAC-SHA256 en tiempo constante);
  - `mercadopago-gateway.ts`: el SDK `mercadopago` 3.7 (`Preference`, `Payment.get`, `Payment.search`), que solo acepta tokens `TEST-…`;
  - `demo-mercadopago.ts`: la pasarela de demostración en memoria y su página ("Pagar", "Rechazar el pago", "Volver sin pagar"), con su propia CSP y hoja de estilos;
  - `MercadoPagoService`: inicia el pago, procesa el retorno (sin `payment_id` anula solo si coinciden la orden y la preferencia), el webhook (401 si la firma no es válida, 200 en lo demás) y la conciliación.
- **Rutas:** `POST /api/v1/payments/mercadopago`, `GET /api/v1/payments/mercadopago/return`, `POST /api/v1/payments/mercadopago/webhook`; `GET /api/v1/payments` trae `gateway`. Swagger actualizado; el cuerpo de inicio se llama ahora `StartPaymentBody`.
- **Conciliación:** `npm run job:payments` concilia WebPay y Mercado Pago, con el log de cada una. La pasarela de demostración vive en la memoria de la API: el job, que corre en otro proceso, no ve sus pagos y deja anulados los pendientes viejos de la demo.
- **Configuración:** `MERCADOPAGO_ACCESS_TOKEN` (solo `TEST-…`) y `MERCADOPAGO_WEBHOOK_SECRET`.

**Frontend**
- **"Mi plan":** "Pagar con WebPay" y "Pagar con Mercado Pago" bajo el mismo total. Mientras uno carga, el otro queda desactivado; el error de conexión nombra la pasarela.
- **"Tus pagos":** cada pago dice su medio ("WebPay · Tarjeta terminada en 6623", "Mercado Pago").

**Verificación**
- **Backend:** lint, typecheck, build y `npm audit --omit=dev` limpios. **392 pruebas**, entre ellas `mercadopago-rules.test.ts` (9) y `mercadopago.test.ts` (16): crear, cada tipo de retorno, el estado de la URL que no cuenta, reintento rechazado → aprobado, webhook válido, repetido, inválido o sin secreto, conciliación con pagos en curso y con una falla, la página de demostración y su CSP, y el SDK cuando hay token.
- **Frontend:** lint (solo los 5 avisos que ya existían), typecheck, build y audit limpios. **419 pruebas unitarias**.
- **E2E:** **130 en verde** con la consola limpia; `payments.spec.ts` suma pagar con Mercado Pago, volver sin pagar y rechazar, y axe a 1920, 1440 y 390 px. Capturas en `docs/capturas/4C-1/`. En la primera corrida completa falló una vez la espera de la URL de vuelta en el pago con Mercado Pago; no se repitió en 4 repeticiones dirigidas ni en la corrida completa siguiente.
- **En vivo** con Playwright en los servidores de desarrollo (pasarela de demostración):
  - pagar 1 mes con Pepe extendió el plan del 21 de marzo al 21 de abril de 2027, con "Mercado Pago · Tarjeta terminada en 4242 · Aprobado";
  - "Volver sin pagar" mostró "Anulaste el pago" sin cambiar el plan;
  - 390 px sin scroll horizontal y consola sin errores ni warnings;
  - `npm run job:payments` terminó en `ok` con WebPay y Mercado Pago.
- **No verificado en vivo:** el sandbox real de Mercado Pago (no hay credenciales de prueba) y el webhook real (necesita una URL pública; 5B-1).
