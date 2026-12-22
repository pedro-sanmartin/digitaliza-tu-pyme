# Sprint 05 · Iteración 5B-1 — Demo lista para publicar y con datos
**Estado:** 🟢 Mergeada en `main` (PR #55) · ✅ Spec aprobada (2026-12-21, Pedro San Martín; alcance y decisiones 1a, 2a, 3a y 4a aprobados en el chat antes de escribirla) · **Issue:** #54 · **Rama:** `pedro/5b-1-demo-publicable`, creada desde `main` después del merge de 5A-2 (PR #53)
**Referencias:** `docs/STACK_TECNOLOGICO.md` §7 (observabilidad), §9 (analítica) y §10 (despliegue) · D-19, D-24, D-25 y D-27 · tabla de KPIs de `docs/PLAN_SPRINTS.md` · `docs/QA_MVP.md`
**Criterio de trabajo (Pedro, 2026-12-21):** todo automatizado; lo que necesite una cuenta queda listo para activarse con una variable, sin bloquear la demo.
---

## Objetivo
Dejar el MVP listo para publicarlo en las cuentas de Pedro (Vercel y Railway, plan Hobby) siguiendo un manual paso a paso, con observabilidad opcional, analítica con consentimiento, respaldos de la BD probados y 20 tiendas de ejemplo sobre las que se miden los KPIs del entregable.

Esta iteración **no publica**: el despliegue lo hace Pedro con el manual (o guiado en el chat) después del merge.

## Historias de usuario (por rol)
- **Como equipo de la plataforma**, quiero publicar la demo siguiendo pasos claros, sin adivinar variables ni comandos.
- **Como visitante**, quiero decidir si acepto cookies de analítica antes de que se carguen.
- **Como equipo de la plataforma**, quiero saber cómo van la activación, la conversión a pago y el NPS con datos que se puedan volver a medir.

## Cuentas
- **Obligatorias:** Vercel (frontend) y Railway (API + PostgreSQL), las dos ya creadas por Pedro, conectadas a su GitHub personal y en plan Hobby. No hace falta borrar los proyectos que ya tiene: ambos planes permiten varios proyectos. Railway Hobby incluye USD 5 de uso al mes compartidos entre proyectos; el manual explica cómo fijar un límite de gasto.
- **Opcionales (gratis, se activan con una variable):** Cloudinary (subir fotos; sin él la subida dice "Las fotos todavía no están disponibles" y la demo usa sus ilustraciones), Sentry (errores), UptimeRobot (disponibilidad) y Google Analytics 4.
- **No hacen falta:** WebPay usa las credenciales públicas de integración de Transbank y Mercado Pago la pasarela de demostración propia (sin dinero real). No hay envío de correos en el MVP.

## Alcance
1. **Configuración de despliegue (sin publicar):**
   - `frontend/vercel.json`: rewrite `/api/*` hacia la API de Railway (D-24, mismo origen para la cookie de refresh), fallback de la SPA a `index.html`, caché larga para `/assets/*` y cabeceras básicas de seguridad;
   - `backend/railway.json`: build con `npm ci && npm run build`, `prisma migrate deploy` antes de arrancar, `npm start` y `/health/ready` como verificación;
   - `prisma` pasa a `dependencies`, porque `migrate deploy` corre en el contenedor de producción;
   - los jobs diarios que ya existen (vencer suscripciones y conciliar pagos) se programan como cron de Railway con su comando de producción (`node dist/jobs/...`).
2. **`deploy/README.md`:** el manual paso a paso, en español y para alguien sin experiencia en estos paneles:
   - crear el proyecto de Railway (API + PostgreSQL 17) desde el repositorio, con la carpeta `backend`;
   - las variables de Railway con cómo generar cada secreto, y el dominio público fijo;
   - crear el proyecto de Vercel con la carpeta `frontend`;
   - cargar la demo (`DEMO_MODE=true` y `npm run db:seed`);
   - los cron, UptimeRobot, Sentry y GA4;
   - el límite de gasto de Railway;
   - una lista de verificación después de publicar.
3. **Sentry (`@sentry/vue` y `@sentry/node`, del STACK):**
   - solo se inicia si existe `VITE_SENTRY_DSN` o `SENTRY_DSN`; vacío = desactivado, sin costo en el bundle (se carga con `import()` dinámico);
   - no envía datos personales (`sendDefaultPii: false`) y filtra cabeceras de autorización y cookies.
4. **GA4 con consentimiento:**
   - un banner de cookies (Aceptar / Rechazar) que se recuerda en el navegador, accesible con teclado y lector de pantalla;
   - solo aparece si existe `VITE_GA_MEASUREMENT_ID`;
   - el script de Google se carga solo después de aceptar;
   - conecta `track()` (eventos `onboarding_step` y `onboarding_complete` de 1B-2) y la vista de página al navegar;
   - "Rechazar" no carga nada, y se puede cambiar la elección desde el pie de la landing ("Preferencias de cookies").
5. **Respaldos (D-25):**
   - `database/backup.sh` y `database/restore.sh` con `pg_dump` y `pg_restore` de PostgreSQL 17, usando la imagen oficial de Docker, así que no hay que instalar nada;
   - `database/README.md` con el procedimiento, y Railway con sus backups diarios;
   - **restauración probada:** respaldo de la BD local, restauración en una base nueva y comparación de los conteos de cada tabla. El resultado queda en el README.
6. **20 tiendas de ejemplo (`npm run db:seed:piloto`):**
   - una semilla aparte de la demo e idempotente, sin tocar la tienda de Doña Rosa;
   - rubros chilenos variados, onboarding completo o a medias, plan gratuito o Emprendedor pagado, productos publicados, 30 días de pedidos y ventas, y respuestas NPS;
   - correos `@piloto.example`, sin datos reales.
7. **Medición de KPIs (`npm run kpis`):**
   - un script que calcula desde la BD:
     - la **activación** (D-22: 4 pasos + ≥ 1 producto publicado, meta ≥ 60 %);
     - la **conversión freemium** (tiendas con plan pagado vigente, meta ≥ 10 %);
     - el **NPS** (promotores − detractores, meta > 40);
   - `docs/KPIS_PILOTO.md` con los valores medidos sobre las 20 tiendas, dejando claro que son datos de ejemplo y que el mismo script sirve con tiendas reales;
   - disponibilidad (UptimeRobot) y carga en 4G quedan con su procedimiento, porque se miden ya publicado.
8. **Textos legales de demostración (decisión 1a, D-27):**
   - Términos y condiciones y Política de privacidad, basados en la Ley 19.628 y en lo que hace el MVP;
   - con un aviso visible al inicio de cada página: "Texto de demostración: no fue revisado por un abogado y no tiene validez legal".
9. **Footer de la landing (decisión 2a):** se publica sin contacto ni redes. El footer ya oculta los enlaces vacíos, y el manual explica qué variable define cada uno. Se quita el bloqueo de 5B-1 del plan.

## Fuera de alcance
- Publicar: lo hace Pedro con el manual después del merge.
- Dominio propio, staging permanente (D-19) y correo transaccional.
- Un panel de KPIs en la app (decisión 3b, descartada).
- Revisión legal de los textos.

## Criterios de aceptación
1. Con las variables de Sentry y GA4 vacías, la app se comporta igual que hoy:
   - el bundle inicial no crece más de 3 KB gz;
   - no se hace ninguna petición a terceros;
   - E2E, axe y Lighthouse en verde.
2. Con `VITE_GA_MEASUREMENT_ID` definido:
   - el banner aparece y no se carga ningún script de Google antes de aceptar;
   - al aceptar se carga y `track()` envía los eventos;
   - al rechazar no se carga nada.

   Se cubre con pruebas unitarias y E2E (las peticiones a Google se interceptan).
3. Con un DSN de Sentry definido, el SDK se inicia con `sendDefaultPii: false`. Se cubre con una prueba unitaria en cada lado.
4. El build de producción del backend arranca con `migrate deploy` y responde `/health/ready`. Se comprueba localmente imitando a Railway: `NODE_ENV=production`, `npm ci`, build y start contra la BD de Docker.
5. El respaldo y la restauración están probados localmente, con los mismos conteos por tabla.
6. `npm run db:seed:piloto` crea 20 tiendas y se puede repetir sin duplicar; `npm run kpis` imprime los 3 KPIs. Hay pruebas de integración de la semilla y del cálculo.
7. Términos y Privacidad muestran el texto de demostración con su aviso, y pasan axe.
8. **Calidad:**
   - lint, typecheck, pruebas, build y audit limpios en los dos lados;
   - la cobertura no baja de las metas;
   - CI en verde.

## Decisiones (aprobadas en el chat, 2026-12-21)
1. **a)** Textos legales de demostración con aviso visible (D-27).
2. **a)** Footer sin contacto ni redes.
3. **a)** KPIs con script e informe, sin pantalla nueva.
4. **a)** Las cuentas se revisan con capturas. Revisadas el 2026-12-21: Vercel Hobby (ya despliega otro repo de `pedro-sanmartin`) y Railway Hobby (ya tiene otro proyecto con PostgreSQL) sirven, sin borrar nada.

## Resultado
Implementada el 2026-12-21.

| # | Alcance | Resultado |
| --- | --- | --- |
| 1–2 | Configuración de Railway y Vercel | `backend/railway.json` (build, `migrate deploy` antes de cada despliegue, healthcheck en `/health/ready`), `backend/railway.job-subscriptions.json` y `railway.job-payments.json` (los dos jobs programados) y `frontend/vercel.json` (rewrite `/api/*` a Railway, D-24; caché de `assets` y encabezados de seguridad). Prisma pasó a `dependencies` para que `migrate deploy` corra en el contenedor. |
| 3 | Sentry, solo con DSN | Backend: `SENTRY_DSN` activa un reporter que envía solo los errores 500, con la ruta enmascarada (`/api/v1/…/:id`) y el id de la petición, sin cookies, encabezados de autorización, cuerpo, consulta ni usuario. Frontend: `VITE_SENTRY_DSN` carga `@sentry/vue` en un chunk aparte. Los dos lados usan `sendDefaultPii: false` y no rastrean rendimiento. |
| 4 | GA4 con consentimiento | Con `VITE_GA_MEASUREMENT_ID` aparece el banner "¿Aceptas cookies de analítica?" con Rechazar y Aceptar del mismo peso. `gtag.js` se carga solo al aceptar; rechazar no carga nada y fija `ga-disable`. La elección se recuerda, y "Preferencias de cookies", en el pie, la reabre. Las visitas se envían sin la consulta de la URL. Mientras está abierto, el banner reserva su alto: no tapa el pie ni la barra "Ver pedido" de la vitrina. |
| 5 | Respaldos | `database/backup.sh`, `restore.sh` y `count-rows.sh`, con PostgreSQL 17 de Docker. Restauración probada en una base nueva: mismos conteos en las 17 tablas, también al restaurar por segunda vez (`database/README.md`). |
| 6 | 20 tiendas de ejemplo | `npm run db:seed:piloto`: 20 tiendas ficticias `@piloto.example`, 59 productos, 1 057 pedidos de 30 días, 4 pagos y 17 respuestas NPS. Es repetible sin duplicar, no toca la demo y se niega si un slug es de otra cuenta. |
| 7 | KPIs | `npm run kpis` (`-- --piloto`, `-- --json`). Sobre las tiendas de ejemplo: activación 70 %, conversión freemium 15 % y NPS 47; las tres metas se cumplen (`docs/KPIS_PILOTO.md`, que deja claro que son datos de ejemplo). Disponibilidad y carga en 4G quedan con su procedimiento. |
| 8 | Textos legales (D-27) | Términos y Privacidad de demostración, basados en lo que hace el MVP (datos que guarda, pagos sin datos de tarjeta, descarga y eliminación de la cuenta, cookies), con el aviso visible al inicio. Se cargan con su página, fuera de la carga inicial. |
| 9 | Footer | Sin contacto ni redes. `frontend/.env.example` y el manual explican cada variable. |
| — | Manual | `deploy/README.md`: paso a paso de Railway, Vercel, Sentry, GA4 y UptimeRobot, más el tope de gasto, la carga de la demo y la revisión después de publicar. |

**Criterios de aceptación**
1. Sin variables, nada cambia:
   - bundle inicial de 89,2 KB gz, 2,0 KB más que en 5A-2;
   - el E2E comprueba que no hay banner ni peticiones a Google;
   - Lighthouse móvil: rendimiento 100 en landing, login y vitrina; accesibilidad 96, 96 y 100, igual que en 5A-2.
2. `e2e/consent.spec.ts`, con un tercer servidor en el puerto 5198 que tiene un ID de prueba y Google interceptado, comprueba:
   - nada se carga antes de elegir ni al rechazar;
   - al aceptar se carga `gtag.js` una vez y se registran las visitas;
   - axe pasa y el pie queda visible a 390 px.

   Las pruebas unitarias cubren `track()` y la reactivación.
3. Las pruebas unitarias del reporter y de `initSentry` verifican `sendDefaultPii: false` y la limpieza de los eventos.
4. Se probó como en producción:
   - el backend del último commit, en una carpeta aparte, con `npm ci`, build y `NODE_ENV=production`;
   - `migrate deploy` corrió sobre una PostgreSQL 17 nueva;
   - `npm start` respondió `/health/ready` con `{"status":"ok","db":"ok"}`;
   - los dos jobs terminaron en `ok`, y la semilla se negó a correr en producción sin `DEMO_MODE=true`.
5. Respaldo y restauración probados (punto 5).
6. Semilla y KPIs probados en `tests/integration/pilot.test.ts` (6 pruebas) y contra la base local.
7. Términos y Privacidad con el aviso; axe en verde a 390 px.
8. Calidad:
   - backend: lint, tipos, 527 pruebas, cobertura de líneas 95,84 %, build y `npm audit` en 0;
   - frontend: lint con 0 errores (siguen los 5 warnings anteriores), tipos, 470 pruebas, cobertura de líneas 76,95 %, build, 146 E2E y `npm audit --omit=dev` en 0.

   `npm audit` con dependencias de desarrollo reporta 5 alertas moderadas nuevas en `@vue/test-utils` (vía `js-beautify` → `glob`/`minimatch`). No llegan a producción y la CI exige `--omit=dev --audit-level=high`. Se actualizan cuando `@vue/test-utils` publique la corrección; `npm audit fix --force` lo bajaría de versión.

