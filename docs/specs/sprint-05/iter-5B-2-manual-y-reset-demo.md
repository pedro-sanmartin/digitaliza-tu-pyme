# Sprint 05 · Iteración 5B-2 — Manual actualizado tras publicar y restablecimiento nocturno de la demo
**Estado:** 🟢 Mergeada en `main` (PR #57) · ✅ Spec aprobada (2026-12-22, Pedro San Martín; alcance aprobado en el chat después de publicar la demo) · **Issue:** #56 · **Rama:** `pedro/5b-2-manual-y-reset-demo`, creada desde `main` después del merge de 5B-1 (PR #55)
**Referencias:** spec 5B-1 · `deploy/README.md` · D-25 (respaldos) · `docs/DEMO.md`
---

## Objetivo
Dejar el repositorio igual a lo que quedó publicado el 2026-12-22, y que la demo pública se mantenga al día sin intervención.

## Contexto
La demo se publicó el 2026-12-22 en https://digitalizatupyme.vercel.app (Vercel, cuenta personal de Pedro) y https://digitalizatupyme-api.up.railway.app (Railway, proyecto nuevo `digitalizatupyme`). Al publicar aparecieron tres cambios de Railway que el manual de 5B-1 no refleja:
- la plantilla de PostgreSQL crea la versión **18**; el proyecto usa 17 (desarrollo, CI y `database/backup.sh`), así que se cambió la imagen a `postgres-ssl:17` con un volumen nuevo;
- Railway ya no acepta `railway.json` ("Config as Code" obsoleto): los servicios se configuraron directamente en sus ajustes, con los mismos valores;
- la base no trae URL pública: para cargar datos y respaldar se abrió un acceso TCP temporal y se cerró al terminar.

Además, Vercel pidió conectar GitHub a la cuenta antes de enlazar el repositorio.

La demo se cargó una vez. Al día siguiente "Ventas hoy" ya marca $0, y lo que cambie cualquier visitante queda para siempre.

## Historias de usuario
- **Como equipo de la plataforma**, quiero que el manual describa lo que de verdad hay que hacer en Railway y Vercel hoy.
- **Como persona que prueba la demo**, quiero ver la panadería de Doña Rosa con ventas del día, sin los cambios de otros visitantes.

## Alcance
1. **Job nocturno `restablecer-demo`:**
   - `src/jobs/reset-demo.job.ts` y `src/jobs/run-reset-demo.ts`, con el mismo patrón de los otros jobs: corre `seedDemo` y queda registrado en `ejecuciones_job`;
   - solo corre con `DEMO_MODE=true`; usa `DEMO_PASSWORD` y `SUPPORT_PASSWORD`, que en producción son obligatorias, así la contraseña no vuelve a la documentada;
   - no toca las 20 tiendas de ejemplo ni otras cuentas (`seedDemo` ya se limita a la demo);
   - en Railway, un servicio cron `job-demo` todos los días a las 04:00 de Chile en verano (`0 7 * * *` UTC), con las variables de la demo.
2. **`deploy/README.md` actualizado:**
   - PostgreSQL: cambiar la imagen a `postgres-ssl:17` y reemplazar el volumen si la plantilla creó otra versión;
   - API y jobs: los ajustes que van en cada servicio (carpeta, build, comando, migraciones, healthcheck, horario), en vez de `railway.json`;
   - acceso temporal a la base (TCP proxy) para cargar la demo y respaldar, y cerrarlo después;
   - Vercel: conectar GitHub en *Authentication* antes de importar el repositorio;
   - una sección con la vía por línea de comandos (`railway` y `vercel`), que fue la que se usó;
   - el job de la demo.
3. **`backend/railway*.json`:** se borran, porque Railway ya no los acepta y confunden. Sus valores quedan en el manual.
4. **Plan y documentos:**
   - 5B-1 queda mergeada (PR #55) y la demo publicada;
   - `docs/DEMO.md` explica el restablecimiento nocturno;
   - `database/README.md` explica cómo respaldar la base de Railway con el acceso temporal.

## Fuera de alcance
- Activar Sentry, GA4 o UptimeRobot: necesitan cuentas de Pedro y siguen opcionales.
- Restablecer las tiendas de ejemplo: sus KPIs no dependen del día.

## Criterios de aceptación
1. `npm run job:demo` restablece la demo y registra la ejecución en `ejecuciones_job`. Sin `DEMO_MODE=true` en producción, o sin las contraseñas, termina en error sin tocar datos. Hay pruebas de integración.
2. El job no cambia las tiendas de ejemplo ni otras cuentas.
3. En Railway, `job-demo` corre con su horario y termina en `ok`; después, la demo publicada muestra ventas de hoy y la contraseña sigue siendo la del archivo de accesos.
4. El manual no menciona `railway.json` y describe los pasos que se usaron al publicar.
5. Lint, tipos, pruebas, build y CI en verde.

## Decisiones
1. Restablecer la demo cada noche a las 04:00 de Chile (aprobado por Pedro el 2026-12-22).

## Resultado
Implementado el 2026-12-22 en `pedro/5b-2-manual-y-reset-demo`.

- **Job `restablecer-demo`:** `backend/src/jobs/reset-demo.job.ts` y `run-reset-demo.ts`, con `npm run job:demo`. Antes de tocar datos valida con `resolveDemoPasswords`: en producción exige `DEMO_MODE=true`, `DEMO_PASSWORD` y `SUPPORT_PASSWORD`. Las filas afectadas son los pedidos sembrados (292). Probado en local: corre `ok`, y con `NODE_ENV=production` sin contraseñas termina en `error` con código 1.
- **Pruebas:** `tests/integration/reset-demo.test.ts`, 6 casos:
  - deshace los cambios de un visitante, deja ventas del día nuevo y deja las contraseñas de las variables;
  - los logs no llevan contraseñas;
  - termina en error sin tocar datos en tres casos: sin `DEMO_MODE`, sin `DEMO_PASSWORD` y sin `SUPPORT_PASSWORD`;
  - deja intactas las 20 tiendas de ejemplo y sus cuentas.
- **Manual:** `deploy/README.md` reescrito según lo publicado:
  - PostgreSQL 17 con un volumen nuevo;
  - tabla de ajustes por servicio en vez de archivos de configuración;
  - `PORT=8080` y dominio con puerto 8080;
  - acceso temporal por TCP proxy para cargar datos y respaldar;
  - tres jobs, incluido `job-demo`;
  - conexión de GitHub en Vercel;
  - sección 5 con la vía por línea de comandos.
- **Archivos borrados:** `backend/railway*.json`. El README raíz ahora apunta al manual.
- **Documentos:** `docs/DEMO.md` explica el restablecimiento nocturno, `database/README.md` explica el respaldo de Railway por el proxy y `backend/.env.example` documenta las variables del job.
- **Verificación:**
  - backend: lint y tipos limpios, 533 pruebas, cobertura de líneas 95,46 %, build con `dist/jobs/run-reset-demo.js` y `npm audit --omit=dev` en 0;
  - frontend: sin cambios;
  - en vivo: después de `job:demo`, el Inicio local muestra "Ventas hoy" $95.400 y 4 pedidos pendientes; la consola solo muestra el 401 esperado de `/auth/refresh` antes de iniciar sesión.
- **Criterio 3, cumplido tras el merge (2026-12-22, registrado en 5B-3):** no se creó antes porque `main` todavía no tenía el job y el cron habría fallado cada noche.
  - En Railway se creó el servicio cron `job-demo` desde `main` (84ffac0), con los ajustes de `deploy/README.md` §1.6, horario `0 7 * * *` y Restart Policy Never.
  - Variables: `DATABASE_URL`, `NODE_ENV=production` y `DEMO_MODE=true`. `DEMO_PASSWORD` y `SUPPORT_PASSWORD` se cargaron por la entrada estándar desde el archivo de accesos, sin mostrarlas.
  - Corrida manual: terminó en `ok` en 2 s, con 292 pedidos restablecidos.
  - En https://digitalizatupyme.vercel.app, la cuenta demo inicia sesión con la contraseña del archivo y el Inicio muestra "Ventas hoy" $95.400. La sesión se mantiene al recargar y la consola solo muestra el 401 esperado antes de iniciar sesión.
