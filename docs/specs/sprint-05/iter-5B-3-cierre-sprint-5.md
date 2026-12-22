# Sprint 05 · Iteración 5B-3 — Cierre del Sprint 5
**Estado:** 🔍 En revisión (PR #59) · ✅ Spec aprobada (2026-12-22, Pedro San Martín; alcance aprobado en el chat: "sí, abre la iteración de cierre 5B-3") · **Issue:** #58 · **Rama:** `pedro/5b-3-cierre-sprint-5`, creada desde `main` después del merge de 5B-2 (PR #57)
**Referencias:** spec 5B-2 · `docs/PLAN_SPRINTS.md` · `deploy/README.md` §1.6
---

## Objetivo
Dejar escrito en el repositorio que el Sprint 5 terminó y que la demo publicada se restablece sola cada noche.

## Contexto
5B-2 se mergeó el 2026-12-22 (PR #57). Después del merge se creó en Railway el servicio cron `job-demo` (criterio 3 de 5B-2), que no podía crearse antes porque `main` aún no tenía el job. La spec de 5B-2 todavía lo marca como pendiente, y el plan muestra 5B-2 en revisión. Como nada se sube directo a `main`, el cierre va en su propia iteración.

## Alcance (solo documentación)
1. **Spec 5B-2:** queda mergeada (PR #57) y el criterio 3 se marca cumplido, con la evidencia de la configuración en Railway.
2. **Plan:**
   - 5B-2 queda 🟢 y 5B-3 se agrega como la última iteración del Sprint 5;
   - una nota de cierre del Sprint 5: qué quedó publicado y cómo se mantiene;
   - lo opcional que necesita cuentas o insumos de Pedro (UptimeRobot, Sentry, GA4, contacto y redes del pie, textos legales definitivos);
   - las fases 2 y 3 del Gantt (lanzamiento y beta) como lo siguiente, que requiere decisiones de Pedro.

## Fuera de alcance
- Cambios de código o de configuración en Railway o Vercel.
- Planificar las fases 2 y 3: se proponen aparte cuando Pedro lo decida.

## Criterios de aceptación
1. La spec 5B-2 no tiene pendientes, y su criterio 3 tiene evidencia.
2. El plan muestra el Sprint 5 completo, lo opcional pendiente y lo que sigue.
3. La demo publicada sigue funcionando: inicio de sesión con la cuenta demo y ventas de hoy en el Inicio, con la consola limpia.
4. CI en verde.

## Decisiones
1. Cerrar el Sprint 5 en una iteración propia, solo de documentación (aprobado por Pedro el 2026-12-22).

## Resultado
Implementado el 2026-12-22 en `pedro/5b-3-cierre-sprint-5`. Solo cambia documentación.

- **Spec 5B-2:** queda mergeada (PR #57). El criterio 3 se marca cumplido, con la evidencia de Railway (`job-demo` en `ok`, 292 pedidos) y de la demo publicada.
- **Plan:**
  - 5B-2 queda 🟢 y 5B-3 se agrega al Sprint 5;
  - nota "Sprint 5 completo", con qué quedó publicado y dónde se opera;
  - lista de lo opcional que necesita cuentas o insumos de Pedro;
  - las fases 2 y 3 del Gantt como lo siguiente.
- **Verificación en vivo (criterio 3):** con las cookies borradas, la cuenta demo inicia sesión en https://digitalizatupyme.vercel.app con la contraseña del archivo de accesos, y el Inicio muestra "Ventas hoy" $95.400. La consola solo tiene el 401 esperado de `/auth/refresh` antes de iniciar sesión, sin warnings.
