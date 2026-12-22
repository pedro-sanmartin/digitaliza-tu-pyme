# Demo "Panadería Doña Rosa"

Datos de demostración de DigitalizaTuPyme (decisión D-04, spec 0E-1). Son **ficticios**: nombres comunes y correos en el dominio reservado `.example`, que no recibe correos.

## Cargar o restablecer la demo
Requisitos: la BD local levantada y migrada (ver README: `docker compose up -d db`, `cd backend`, `npm ci`, `npm run db:deploy`).

```bash
cd backend
npm run db:seed        # o: npx prisma db seed
```

- **Restablece** la tienda demo cada vez: borra lo que se haya cambiado en ella y la vuelve a crear igual. No toca ninguna otra cuenta ni tienda.
- Las fechas son **relativas al día en que se corre** (hora de Chile): para "refrescar" la demo otro día, basta volver a correrlo.
- **En producción no corre**: con `NODE_ENV=production` se niega salvo que `DEMO_MODE=true`.
- `npm run job:demo` hace lo mismo como job: queda registrado en la tabla `ejecuciones_job` y, con `NODE_ENV=production`, exige además `DEMO_PASSWORD` y `SUPPORT_PASSWORD`.

### Demo publicada: restablecimiento nocturno
La demo publicada (https://digitalizatupyme.vercel.app) se restablece **todas las noches a las 04:00 de Chile** en verano (`0 7 * * *` UTC; 03:00 en invierno) con el job `job-demo` de Railway (spec 5B-2, `deploy/README.md` §1.6). Cada mañana la panadería tiene ventas del día y vuelve a estar como nueva, sin los cambios de los visitantes. Las contraseñas no cambian: son las de `DEMO_PASSWORD` y `SUPPORT_PASSWORD`, guardadas fuera del repositorio. Las 20 tiendas de ejemplo (`docs/KPIS_PILOTO.md`) no se restablecen.

## Cuenta demo
| Rol | Correo | Contraseña |
|---|---|---|
| Emprendedora (`admin_tienda`) | `maria@donarosa.example` | `Marraquetas recién salidas 2026` |
| Equipo de soporte (`admin_plataforma`, 4D-1) | `soporte@digitalizatupyme.example` | `Bandeja de soporte demo 2026` |

Las contraseñas son **solo para entornos locales o de demostración**. Para una demo pública, define `DEMO_PASSWORD` y `SUPPORT_PASSWORD` en el entorno antes de correr el seed y guarda el acceso **fuera del repositorio** (estándar §13).

## Qué contiene
- **María González**, dueña de **Panadería Doña Rosa** (Plan Gratuito, onboarding completo).
- **6 productos** en 3 categorías, con stock y mínimos: Marraqueta 45/20, Hallulla 38/15, Pan amasado 22/10, **Torta de chocolate 3/5 (stock bajo)**, Empanada de pino 18/10 y **Sopaipillas 0/20 (agotado)**.
- **6 pedidos activos de hoy** (los últimos números): Juan Pérez (nuevo), Ana Muñoz (en preparación), Luis Rojas (despachado), Carmen Silva (nuevo), Pedro González (en preparación) y María Torres (entregado).
- **8 semanas de ventas** (pedidos entregados, ~290 en total). Los **últimos 7 días** suman **$285.000**: $32.000, $36.000, $34.000, $39.000, $49.000, $50.000 y $45.000 (hoy). La semana anterior suma $241.500 (~ +18 %). Canales: tienda física ~60 %, web ~30 %, WhatsApp ~10 %.

- **2 tickets de soporte** de María (4D-1): uno abierto ("¿Cómo cambio el color de mi vitrina?") y uno resuelto con la respuesta del equipo. La tienda tiene más de 7 días, así que el Inicio muestra la **encuesta NPS** hasta que María la responda o toque "Ahora no".

Los contadores de la app se calculan desde estos datos, así que pueden diferir de los números fijos de los mockups (D-04).

## Qué muestra cada pantalla
| Pantalla | Hoy | Cuando exista |
|---|---|---|
| Inicio (`/dashboard`) | "Hola, María González" | Ventas de hoy ($45.000), pedidos pendientes, 3 alertas… (2C-1) |
| Productos | Placeholder | Los 6 productos y "6 de 100" (2A-1) |
| Inventario | Placeholder | Torta en stock bajo y Sopaipillas agotadas (2B-1) |
| Pedidos | Placeholder | Los 6 pedidos activos y sus acciones (3A-1) |
| Reportes | Placeholder | Últimos 7 días: $285.000, ranking y canales (3C-1) |
| Mi cuenta | Sus datos y los de la tienda (editables), Mi plan y pagos, Soporte, Privacidad y datos (descargar; eliminar está bloqueado para la cuenta demo), cerrar sesión | — |
| Bandeja de soporte (`/admin/soporte`, cuenta de soporte) | Resumen del NPS, tickets por estado y responder | — |

## Guion de presentación (5 minutos)
1. **El problema (30 s).** María tiene una panadería de barrio; anota pedidos en un cuaderno y por WhatsApp, y no sabe cuánto vende por semana.
2. **Entrar (30 s).** En `/login`, con la cuenta demo. Muestra que funciona igual en el celular (barra inferior) y en el computador (barra lateral).
3. **Su negocio de un vistazo (1 min).** Inicio: saludo, ventas de hoy y pedidos pendientes (a medida que lleguen las pantallas de 2C-1).
4. **Catálogo e inventario (1 min).** Los 6 productos; la Torta de chocolate avisa stock bajo y las Sopaipillas están agotadas.
5. **Pedidos (1 min).** Los pedidos de hoy por estado: aceptar el de Juan Pérez, despachar el de Ana Muñoz.
6. **Reportes (1 min).** $285.000 en la semana, +18 % sobre la anterior; la Marraqueta es lo que más se vende; 60 % de las ventas son en el local.
7. **Cierre (30 s).** Mi cuenta → cerrar sesión. Después de presentar, `npm run db:seed` deja la demo como nueva; en la demo publicada lo hace el job de cada noche.

## Dejar una base sin datos demo
El seed solo se corre a mano o con el job `job-demo`: una base nueva (por ejemplo, producción) **no tiene datos demo** mientras nadie lo ejecute. Para volver a una base local vacía, borra el volumen de Docker y vuelve a migrar: `docker compose down -v`, `docker compose up -d db` y `npm run db:deploy` (se pierden todos los datos locales).
