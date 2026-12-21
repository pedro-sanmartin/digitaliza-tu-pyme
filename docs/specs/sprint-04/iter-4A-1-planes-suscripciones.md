# Sprint 04 · Iteración 4A-1 — Planes y suscripciones freemium
**Estado:** ✅ Spec aprobada (2026-12-20, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #42 · **Rama:** `pedro/4a-1-planes-suscripciones`, creada desde `main` después del merge de 3C-2 (PR #41)
**Referencias:** RB-01 (100 productos en el plan gratuito) · RB-02 (Plan Emprendedor a $9.990 CLP/mes) · D-07 · D-08 (qué incluye cada plan) · D-11 (las pasarelas cobran solo la suscripción) · D-17 (avisos solo en la app) · `docs/STACK_TECNOLOGICO.md` §9 (job de expiración) · `.cursorrules` §8 (auditoría)
---

## Objetivo
Que cada tienda tenga un **plan vigente con fecha de término**, que el emprendedor **vea su plan y cuándo vence**, y que al vencer el Plan Emprendedor la tienda **vuelva sola al plan gratuito sin perder nada**. Esta iteración deja listo el servicio de cambio de plan que usarán los pagos de 4B-1 (WebPay) y 4C-1 (Mercado Pago); todavía no se cobra.

## Historias de usuario (por rol)
- **Como emprendedor/a**, quiero ver en "Mi cuenta" mi plan, cuánto cuesta, qué incluye y hasta cuándo está vigente.
- **Como emprendedor/a con el Plan Emprendedor**, quiero un aviso en la app antes de que mi plan venza y otro cuando venció, para saber qué cambió.
- **Como equipo de DigitalizaTuPyme**, queremos activar el Plan Emprendedor de una tienda (demo y piloto) con un comando que deje auditoría, mientras no existen los pagos.
- **Como plataforma**, queremos que un job diario venza los planes pagados y deje registro de cada ejecución.

## Alcance
**Backend** (módulo nuevo `plans`, por capas, como lo nombra `STACK_TECNOLOGICO.md`).

1. **`GET /api/v1/plans`** (pública, sin sesión): los planes activos ordenados por precio, con `code`, `name`, `monthlyPriceClp`, `productLimit` (`null` = sin límite) y `advancedReports`. La usan los avisos de plan y "Mi plan" para no repetir precios en el frontend (decisión 5).
2. **`GET /api/v1/subscriptions/me`** (sesión, rol `admin_tienda`, siempre la tienda de la sesión):
   - **`plan`:** el plan actual de la tienda, con los mismos campos de `/plans`.
   - **`subscription`:**
     - `status`, `startsAt` y `endsAt`;
     - `lastDay`: el último día de vigencia, `AAAA-MM-DD` en la hora de Chile;
     - `daysLeft`: días que quedan contando hoy hasta `lastDay`, 0 el último día.
     - En el plan gratuito, o en un plan pagado sin término (asignado por el equipo, como la demo), `endsAt`, `lastDay` y `daysLeft` van en `null`.
   - **`notice`** (decisión 4), que alimenta la campana:
     - `{ kind: 'expiring', lastDay, daysLeft }` si el plan pagado vence en 3 días o menos (`daysLeft` ≤ 3);
     - `{ kind: 'expired', lastDay, planName }` si la tienda volvió al plan gratuito porque su plan pagado venció hace 7 días o menos;
     - `null` en los demás casos.
   - Una cuenta sin tienda → 409 "Crea tu tienda antes de ver tu plan."
3. **Vigencia** (decisión 4): un **mes calendario** desde el día de activación en la hora de Chile, y vence a la **medianoche de Chile** al terminar su último día.
   - Si se activa el 20 de diciembre, el último día es el 20 de enero y `endsAt` es el 21 de enero a las 00:00 de Chile.
   - Si el día no existe en el mes de destino, se usa el último día del mes: del 31 de enero se pasa al 28 o 29 de febrero.
   - Activar N meses suma N meses calendario.
4. **Servicio de cambio de plan** (`PlansService`), en una transacción y con **auditoría** `plan.change` (entidad `tienda`, plan y término anteriores y nuevos, actor y motivo):
   - **Activar un plan pagado por N meses (1 a 12):**
     - si la tienda ya tiene ese plan vigente con término, **se extiende** desde su término (renovación);
     - si no, la suscripción actual pasa a `cancelada` con `fecha_fin` = ahora, se crea una nueva `activa` con su término y la tienda cambia de plan.
     - El plan gratuito no se "activa": la tienda vuelve a él solo al vencer.
   - **Vencer:** ver el punto 5.
   - Es el único lugar que cambia `tiendas.plan_id` desde ahora (además del alta de la tienda).
5. **Vencimiento** (STACK §9), para cada suscripción `activa` de un plan pagado con `fecha_fin` ≤ ahora, en una transacción por tienda:
   - la suscripción pasa a `vencida`, se crea una del plan gratuito `activa` desde ahora y la tienda vuelve al plan gratuito;
   - **no se borra nada.** Si la tienda tiene más productos **publicados** que el límite del plan gratuito (100), siguen publicados los **100 más vendidos de los últimos 30 días** (unidades de pedidos no cancelados; en empate, los más nuevos) y el resto queda **sin publicar** (decisión 3). Esos productos siguen en el catálogo y en el inventario;
   - auditoría `plan.expire` (actor `null` = sistema) con el plan anterior, el último día y los productos que quedaron sin publicar (cantidad e ids, sin nombres de clientes);
   - es **idempotente:** correrlo dos veces no cambia nada la segunda vez.
6. **Job diario** `npm run job:subscriptions`. En producción lo corre el cron de Railway, que se configura en 5B-1; en desarrollo se corre a mano.
   - **Registro de cada ejecución** (decisión 2) en la tabla nueva **`ejecuciones_job`**, con una migración nueva: `id`, `nombre`, `inicio`, `fin`, `estado` (`en_curso`, `ok`, `error`, con CHECK), `filas_afectadas` y `detalle` (mensaje del error, sin datos personales).
   - También deja un log de inicio y fin con pino.
   - Si falla una tienda, sigue con las demás y la ejecución termina en `error` con el detalle; las tiendas que sí vencieron quedan vencidas.
   - Sale con código distinto de 0 si la ejecución terminó en `error`, para que el cron lo marque.
7. **Activación manual** (decisión 1) `npm run plan:activate -- <slug> <meses>`: llama a `PlansService` con el Plan Emprendedor y queda en la auditoría con actor `null` y el motivo "Activación manual del equipo". Valida el slug y los meses (1 a 12) y muestra el plan y el último día resultantes. La bandeja de `admin_plataforma` llega en 4D-1.
8. **Datos existentes:** la demo sigue en el Plan Emprendedor **sin término** (no vence aunque no se resiembre). El escenario E2E `reportes` deja una sola suscripción, Emprendedor sin término. Se agregan los escenarios E2E `plan-por-vencer` (vence en 2 días) y `plan-vencido` (volvió al gratuito ayer).
9. **Swagger:** etiqueta `plans` con los 2 endpoints y sus esquemas.

**Frontend**
10. **"Mi plan" en `/cuenta`**, una tarjeta de solo lectura:
    - el plan con su precio ("Plan Gratuito" o "Plan Emprendedor · $9.990 al mes"), el estado y la vigencia ("Vigente hasta el 20 de enero de 2027 · quedan 31 días" o "Sin fecha de término");
    - lo que incluye, según el plan: el límite de productos, los reportes de 7 días o los avanzados, ventas por canal y descarga en Excel;
    - en el plan gratuito, lo que suma el Plan Emprendedor y su precio, con "Muy pronto podrás contratarlo desde aquí" (el pago llega en 4B-1);
    - con su carga, su error con reintentar y el aviso de vencimiento cuando corresponde.
11. **La campana pasa a "Avisos"** (decisión 4): suma al número los avisos del plan y muestra dos grupos.
    - **"Tu plan":**
      - "Tu Plan Emprendedor vence en 2 días (20 de enero)" o "vence hoy";
      - "Tu Plan Emprendedor venció el 20 de enero: volviste al Plan Gratuito".
      - Cada aviso lleva a `/cuenta`.
    - **"Stock":** las alertas de siempre.
    - El botón se llama "Avisos: N" y el panel "Avisos".
12. **Avisos de plan existentes** (decisión 5): "Mejorar plan" del catálogo y del Inicio, y "Conocer el plan" de Reportes, siguen informando que el pago llega muy pronto, pero muestran el precio y los beneficios de `GET /plans`.

## Seguridad y privacidad
- **Aislamiento:** `subscriptions/me` solo responde por la tienda de la sesión; no hay ids en la URL. El cambio de plan no tiene endpoint en esta iteración: solo el script del equipo y el job, que no son alcanzables desde la web.
- **El plan manda en el servidor:** el límite de productos (RB-01) y los reportes avanzados (D-08) ya se validan en el servidor contra el plan actual; al vencer, se aplican solos desde la siguiente petición.
- **Auditoría** (`.cursorrules` §8): cada cambio de plan y cada vencimiento, con valores anteriores y nuevos y sin datos personales.
- **El registro del job** no guarda datos personales; el `detalle` es el mensaje técnico del error.
- **`/plans` es pública** y solo expone datos comerciales.

## Criterios de aceptación
1. `GET /plans` devuelve el Plan Gratuito ($0, 100 productos, sin reportes avanzados) y el Plan Emprendedor ($9.990, sin límite, con reportes avanzados).
2. `GET /subscriptions/me` devuelve plan, vigencia y aviso en cada estado: gratuito, Emprendedor sin término, Emprendedor que vence en 3 días o menos, y gratuito tras un vencimiento de hace 7 días o menos. Sin tienda responde 409, y nunca muestra otra tienda.
3. `PlansService` activa el Plan Emprendedor por N meses con la vigencia de mes calendario y cierre a medianoche de Chile, incluido el fin de mes. Si ya está vigente, extiende desde el término. Todo queda en la auditoría.
4. El job vence los planes pagados con término pasado: la tienda vuelve al gratuito y, con 105 productos publicados, quedan publicados los 100 más vendidos de 30 días, sin borrar ninguno. Queda registrado en `ejecuciones_job` y en la auditoría, y correrlo de nuevo no cambia nada.
5. Una falla en el job queda en `ejecuciones_job` como `error` con su detalle, y el comando sale con un código distinto de 0.
6. `npm run plan:activate -- <slug> <meses>` activa el plan, muestra el último día y rechaza un slug inexistente o meses fuera de 1 a 12.
7. "Mi plan" en `/cuenta` muestra el plan, el precio, la vigencia y lo que incluye. La campana "Avisos" muestra los avisos de por vencer y de vencido, que llevan a `/cuenta`, junto a las alertas de stock. Los avisos de plan muestran el precio de la API.
8. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y `npm audit --omit=dev` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/4A-1/`;
   - CI en verde.

## Plan de pruebas
- **Unitarias (backend):** vigencia (mes calendario, fin de mes, extensión, medianoche de Chile y cambio de horario), días restantes y tipo de aviso.
- **Integración (backend), contra PostgreSQL real:**
  - `/plans`;
  - `/subscriptions/me` en sus cuatro estados, sin tienda y aislado por tienda;
  - activar y extender, con auditoría;
  - vencimiento con 105 productos (cuáles quedan publicados), idempotencia, registro del job y su error;
  - script de activación;
  - rutas en el OpenAPI.
- **Unitarias (frontend):** textos de vigencia y avisos, la tarjeta "Mi plan" en sus estados y la campana con avisos de plan y de stock (se ajustan las pruebas de la campana).
- **E2E** contra la API real:
  - "Mi plan" con el plan gratuito, con el Emprendedor sin término y con el que vence pronto;
  - la campana con el aviso de por vencer y el de vencido;
  - el precio en el aviso de "Mejorar plan";
  - axe y capturas a 1920, 1440 y 390 px.
  - Se ajustan los E2E que usan la campana.
- **En vivo:**
  - activar el plan de una tienda con el script;
  - forzar su vencimiento en la base de desarrollo y correr el job;
  - revisar "Mi plan", la campana y la consola sin errores ni warnings.

## Fuera de alcance
- Cobrar: WebPay (4B-1) y Mercado Pago (4C-1); el botón "Contratar" llega con ellos.
- Bandeja de `admin_plataforma` para cambiar planes (4D-1) y la página de estado con el último job (5B-1).
- Configurar el cron de Railway (5B-1): aquí queda el comando listo.
- Renovación automática (`renovacion_automatica`), prorrateos, cupones y facturación.
- Avisos fuera de la app, como correo o WhatsApp (D-17).

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-20 por Pedro San Martín en el chat ("si, apruebo tus recomendaciones"): **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Mientras no hay pagos, el Plan Emprendedor se activa con el script `npm run plan:activate -- <slug> <meses>`, que usa el servicio auditado; la bandeja de `admin_plataforma` llega en 4D-1.
2. Cada ejecución del job queda en una tabla nueva `ejecuciones_job` (nombre, inicio, fin, resultado y filas afectadas), además del log.
3. Al volver al gratuito con más de 100 productos publicados, siguen publicados los 100 más vendidos de los últimos 30 días (en empate, los más nuevos); el resto queda sin publicar, nunca borrado.
4. Vigencia de un mes calendario que vence a medianoche de Chile, con aviso en la campana 3 días antes y al vencer (D-17).
5. Los avisos "muy pronto" de plan se mantienen, con precio y beneficios leídos de `GET /plans`; el botón de pago llega en 4B-1.

## Resultado
Implementada en la rama `pedro/4a-1-planes-suscripciones` (2026-12-20) y revisada manualmente por Pedro (2026-12-20). Mergeada en `main` (PR #43).

**Backend**
- **Módulo `plans`:**
  - `plans.rules.ts`: vigencia de mes calendario con el ajuste a fin de mes (31 de enero + 1 mes → 28 de febrero), término a la medianoche de Chile, extensión desde el término, días restantes, tipo de aviso y qué productos siguen publicados.
  - `PlansRepository`: bloquea la tienda (`FOR UPDATE`) antes de cambiar su plan.
  - `PlansService`:
    - `activate` renueva si el mismo plan sigue vigente; si no, cierra la suscripción actual como `cancelada` y abre la nueva. Queda en la auditoría `plan.change`.
    - `expire` usa una transacción por tienda: deja la suscripción `vencida`, abre la gratuita y despublica lo que sobra. Queda en la auditoría `plan.expire`, sigue con las demás tiendas si una falla y correrlo dos veces no cambia nada.
- **Rutas y Swagger:**
  - `GET /api/v1/plans`, pública;
  - `GET /api/v1/subscriptions/me`, para `admin_tienda`, con 409 si no hay tienda;
  - esquemas `Plan`, `Plans` y `MySubscription`.
- **Tabla `ejecuciones_job`** (decisión 2): migración `20261220235836_ejecuciones_job`, con checks de estado, filas ≥ 0 y fechas. `jobs/job-runner.ts` registra cada ejecución (`en_curso` → `ok` o `error` con el detalle) y el log.
- **Comandos:**
  - `npm run job:subscriptions`: vence los planes pagados y sale con código 1 si falla;
  - `npm run plan:activate -- <slug> <meses>` (decisión 1): por ejemplo, "Plan Emprendedor activado para "mi-tienda": vigente hasta el 2027-01-20 (hora de Chile).".
- **E2E:** `scripts/e2e-users.ts` agrega los escenarios `plan-por-vencer` (último día pasado mañana) y `plan-vencido` (gratuito desde hoy, tras un Emprendedor cuyo último día fue ayer). `reportes` queda con una sola suscripción, Emprendedor sin término.

**Frontend**
- **`features/plans`:**
  - API `plansApi.list()` (sin sesión) y `plansApi.mine()`, con las consultas `usePlans` y `useMySubscription`;
  - textos en `lib/plans.ts`: precio, beneficios, vigencia ("quedan N días", "queda 1 día", "vence hoy") y avisos.
- **"Mi plan" en `/cuenta`** (`#mi-plan`):
  - plan, precio, vigencia y lo que incluye;
  - el aviso de por vencer o de vencido. El de vencido explica que los productos siguen en el catálogo;
  - en el gratuito, lo que suma el Plan Emprendedor, con "Muy pronto podrás contratarlo desde aquí.";
  - su carga y su error con reintentar.
- **Campana "Avisos"** (decisión 4):
  - el grupo "Tu plan" con un enlace a `/cuenta#mi-plan` y el grupo "Stock";
  - el número suma ambos y el botón se llama "Avisos: N";
  - vuelve a pedir la suscripción al cambiar de ruta y al abrirse.
- **Avisos existentes** (decisión 5): "Mejorar plan" (catálogo e Inicio) y el aviso de Reportes muestran el precio y los beneficios de `GET /plans`.

**Ajustes al implementar**
- **Modelo:** `store.planId` se actualiza junto con la suscripción, para que el límite de productos y los reportes de 2A-1 y 3C-1 sigan leyendo el plan de la tienda sin cambios.
- **Pruebas:** la integración vuelve a iniciar sesión cuando cambia el reloj de la app, porque el token de acceso dura 15 minutos y se valida con ese reloj.

**Verificación**
- **Backend:**
  - lint, typecheck, build y `npm audit --omit=dev` limpios;
  - **334 pruebas**, entre ellas:
    - `plans-rules.test.ts`: fin de mes, extensión, medianoche de Chile, cambio de horario y avisos;
    - `plans.test.ts` (12): los 4 estados de `/subscriptions/me`, 409 sin tienda, aislamiento entre tiendas, activar y extender con auditoría, vencimiento con 105 productos (quedan los 100 más vendidos), idempotencia, registro del job y su error, y el script de activación.
- **Frontend:**
  - lint (solo los 5 avisos que ya existían en pruebas de `app/`), typecheck, build, audit y check-tokens limpios;
  - **400 pruebas:** `plans.test.ts` (7), `plans-components.test.ts` (6) y la campana (8).
- **E2E completa: 117/117**, con la consola limpia.
  - `plans.spec.ts` (8):
    - `GET /plans` sin sesión;
    - "Mi plan" en el gratuito, en el Emprendedor sin término y en el que vence pronto;
    - la campana con el aviso de por vencer y el de vencido, y su enlace a "Mi plan";
    - axe y capturas a 1920, 1440 y 390 px, en `docs/capturas/4A-1/`.
  - Ajustes: el precio en "Mejorar plan" (catálogo) y en el aviso de Reportes; la campana se llama "Avisos" en `inventory.spec.ts`.
- **En vivo,** en el servidor de desarrollo, con una tienda de prueba:
  - "Mi plan" de la demo: Emprendedor sin término;
  - la tienda nueva parte en el gratuito;
  - `plan:activate` deja "quedan 31 días";
  - con 2 días por delante, la campana muestra el aviso y lleva a "Mi plan";
  - al forzar el término, el job la vence (1 fila) y una segunda corrida no cambia nada (0 filas). Aparece el aviso de vencido;
  - el aviso de Reportes muestra $9.990 al mes;
  - revisado también a 390 px;
  - consola sin errores ni warnings.
