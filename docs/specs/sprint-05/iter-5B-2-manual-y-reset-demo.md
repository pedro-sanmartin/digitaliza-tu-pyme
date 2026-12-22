# Sprint 05 · Iteración 5B-2 — Manual actualizado tras publicar y restablecimiento nocturno de la demo
**Estado:** ✅ Spec aprobada (2026-12-22, Pedro San Martín; alcance aprobado en el chat después de publicar la demo) · **Issue:** #56 · **Rama:** `pedro/5b-2-manual-y-reset-demo`, creada desde `main` después del merge de 5B-1 (PR #55)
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
_Se completa al terminar la implementación._
