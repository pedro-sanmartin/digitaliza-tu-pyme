# KPIs del piloto

> **Datos de ejemplo.** Las cifras de este informe salen de **20 tiendas ficticias** creadas por `npm run db:seed:piloto` (spec 5B-1). No son mediciones de usuarios reales: los perfiles se eligieron para cubrir todos los casos que el cálculo debe distinguir y muestran que la medición funciona de punta a punta. Con tiendas reales se usa **el mismo script** (`npm run kpis`), sin cambios.

## Cómo se mide

Desde `backend/`, con `DATABASE_URL` apuntando a la base (local, o la URL pública de Railway):

```bash
npm run db:seed:piloto     # crea o reemplaza las 20 tiendas de ejemplo (solo cuentas @piloto.example)
npm run kpis -- --piloto   # KPIs solo de las tiendas de ejemplo
npm run kpis               # KPIs de todas las tiendas activas, sin la demo de Doña Rosa
npm run kpis -- --json     # lo mismo, en JSON
```

`npm run kpis` solo lee la base. La semilla se puede repetir: borra y vuelve a crear únicamente las cuentas `@piloto.example`, nunca la demo ni otras cuentas, y en producción solo corre con `DEMO_MODE=true`.

| KPI | Meta | Definición que usa el script |
| --- | --- | --- |
| Activación | ≥ 60 % | Tiendas con `estado_onboarding = 'completo'` (los 4 pasos de D-22) **y** al menos 1 producto publicado, sobre las tiendas activas. |
| Conversión freemium | ≥ 10 % | Tiendas con una suscripción `activa` a un plan de precio > 0 y fecha de término futura, sobre las tiendas activas. Un plan pagado vencido no cuenta. |
| NPS | > 40 | Última respuesta de cada usuario (0–10): % promotores (9–10) − % detractores (0–6), redondeado. |

Quedan fuera del cálculo las tiendas eliminadas (anonimizadas), las cuentas de soporte y la tienda demo.

## Resultado sobre las 20 tiendas de ejemplo

Medición del 2026-12-21 con `npm run kpis -- --piloto` sobre la base local:

```
Activación (D-22):     70 % (14 de 20) · meta ≥ 60 % · cumple
Conversión freemium:   15 % (3 de 20) · meta ≥ 10 % · cumple
NPS:                   47 (17 respuestas: 10 promotores, 5 pasivos, 2 detractores) · meta > 40 · cumple
```

La semilla creó 59 productos, 1 057 pedidos de los últimos 30 días, 4 pagos aprobados y 17 respuestas NPS. Las pruebas de integración (`tests/integration/pilot.test.ts`) verifican estos mismos valores con una fecha fija.

### Las tiendas de ejemplo

| Caso | Tiendas | Cuenta para |
| --- | --- | --- |
| Onboarding completo, productos publicados, plan gratuito | 10 (verdulería, empanadas, ropa infantil, tejidos, barbería, miel, florería, huevos, joyas, panadería) | Activación |
| Onboarding completo, productos publicados, **Plan Emprendedor vigente** | 3 (almacén, pastelería, cosmética) | Activación y conversión |
| Onboarding completo, **plan pagado vencido** (volvió al gratuito) | 1 (café) | Activación; no conversión |
| Onboarding completo **sin productos publicados** | 1 (librería) | Ninguno |
| Onboarding a medias (pasos 1 a 4) | 5 (frutos secos con productos publicados, ferretería, peluquería canina, ropa urbana, velas) | Ninguno |

Todas las cuentas usan correos `@piloto.example` (un dominio reservado que no recibe correo), teléfonos `+569000000xx` y nombres inventados. La contraseña común es `Tiendas de ejemplo del piloto 2026`, o la que se defina en `PILOT_PASSWORD`.

## KPIs que se miden con la demo publicada

| KPI | Meta | Procedimiento |
| --- | --- | --- |
| Disponibilidad | ≥ 99,5 % | Monitores de UptimeRobot cada 5 minutos sobre `/health/live` de la API y sobre la home (ver `deploy/README.md`). El porcentaje se lee en el panel de UptimeRobot tras al menos 7 días publicados. |
| Carga en 4G | < 3 s | En Chrome, DevTools → *Lighthouse* → *Mobile* (simula 4G lenta) sobre la URL publicada de la home y de una vitrina; se anota el *Largest Contentful Paint*. Localmente, Lighthouse ya dio rendimiento 100 (spec 5A-1). |
