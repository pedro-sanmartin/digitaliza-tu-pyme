# Sprint 00 · Iteración 0E-1 — Seed demo "Panadería Doña Rosa"
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín) · 🟢 PR #13 mergeado el 2026-12-17 · **Issue:** #12 · **Rama:** `pedro/0e-1-seed-demo`, creada desde `main` después del merge de 0D-1 (PR #11)
**Referencias:** D-04 (datos demo) · D-07 (límite 100 productos) · RB-03 (stock bajo) · RB-04 (estados del pedido) · `.cursorrules` §6 (seed idempotente, solo desarrollo o `DEMO_MODE=true`) · `docs/ESTANDAR_DESARROLLO_SDD_IA.md` §13 · `docs/LINEAR_ESTRUCTURA.md` [0E-1] · STACK §2, §5 · spec 0B-1 (esquema y CHECK) · mockups P3–P7
---

## Objetivo
Que la app local **se vea real**: con un comando queda cargada la tienda "Panadería Doña Rosa" con sus productos, stock, pedidos y dos meses de ventas, coherentes entre pantallas. Sirve para revisar cada iteración siguiente (catálogo, inventario, pedidos, dashboard y reportes se construyen sobre estos datos) y para presentar el proyecto.

## Historias de usuario (por rol)
- **Como equipo (Pedro + IA)**, quiero cargar o restablecer la demo con un comando, para revisar cada pantalla con datos realistas.
- **Como presentador/a**, quiero entrar como "María", la dueña de la panadería, y mostrar un negocio con movimiento, siguiendo un guion.
- **Como responsable de producción**, quiero que el seed sea imposible de correr por error en producción.

## Datos que siembra (D-04)
**Usuaria y tienda**
- **María González**, `admin_tienda`, con consentimiento de privacidad registrado; correo y contraseña según la decisión 1.
- **Panadería Doña Rosa** · slug `panaderia-dona-rosa` · rubro "Panadería" · onboarding `completo` · **Plan Gratuito** con suscripción activa.
- Categorías: **Panes**, **Pastelería**, **Empanadas y frituras**.

**Productos** (los 6 de los mockups, publicados, con inventario y un movimiento de "Carga inicial")
| Producto | Precio | Stock / mínimo | Estado (RB-03) |
|---|---|---|---|
| Marraqueta | $1.500 c/u | 45 / 20 | Disponible |
| Hallulla | $1.200 c/u | 38 / 15 | Disponible |
| Pan amasado | $1.800 c/u | 22 / 10 | Disponible |
| Torta de chocolate | $12.000 | 3 / 5 | Stock bajo |
| Empanada de pino | $2.200 c/u | 18 / 10 | Disponible |
| Sopaipillas | $350 c/u | 0 / 20 | Agotado |

**Pedidos activos** (clientes, productos y estados de P6; creados hoy; códigos según la decisión 4; totales según la decisión 5)
| Cliente | Productos | Estado |
|---|---|---|
| Juan Pérez | 2 marraquetas | Nuevo |
| Ana Muñoz | 1 torta de chocolate | En preparación |
| Luis Rojas | 3 pan amasado | Despachado |
| Carmen Silva | 10 hallullas + 5 empanadas | Nuevo |
| Pedro González | 20 sopaipillas | En preparación |
| María Torres | 1 pan amasado + 2 marraquetas | Entregado |

**Historial de ventas** (8 semanas, `LINEAR_ESTRUCTURA` [0E-1])
- Pedidos **entregados**, de 4 a 9 por día, con productos de la tienda, canales **tienda física / web / WhatsApp** en proporción cercana a 60 / 30 / 10 % (P7) y un ranking por unidades que respeta el de P7 (Marraqueta > Hallulla > Pan amasado > Empanada > Torta).
- **Últimos 7 días:** el total diario es exactamente el de P7: $32.000, $36.000, $34.000, $39.000, $49.000, $50.000 y $45.000 (el último es hoy, contando el pedido entregado de María Torres). Suman **$285.000**, como "Ventas totales" de P7.
- **7 semanas anteriores:** totales diarios entre $32.000 y $50.000. La semana anterior suma cerca de $241.500, para que la variación sea ~ +18 % (P7).
- Es **determinista**: los mismos datos en cada corrida (generador con semilla fija), salvo las fechas según la decisión 3.
- **Contadores calculados desde los datos** (D-04): "Pedidos completados", "Ticket promedio", unidades por producto, etc. salen de lo sembrado aunque no coincidan con los números fijos de los mockups.

## Alcance
**Backend**
1. **`backend/prisma/seed.ts`** (STACK §5), con la lógica en `src/modules/demo/` para poder probarla:
   - crea la usuaria con el mismo servicio de registro de 0C-1 (`AuthService`: política de contraseña, bcrypt y consentimiento), como lo haría la API;
   - lo que hoy **no tiene API** (tienda, productos, inventario, pedidos e historial con fechas pasadas) va directo con Prisma, en una transacción. Cuando existan los endpoints (2A-1, 2B-1, 3A-1…), el seed los irá usando (estándar §13: "crece en cada iteración");
   - respeta todas las restricciones de la BD (CHECK de 0B-1): `subtotal = cantidad × precio`, estados válidos, slug y correo en minúsculas.
2. **Idempotente** según la decisión 2. Solo toca la tienda demo (por su slug) y su usuaria: nunca otros usuarios ni tiendas.
3. **Protección:** se niega a correr si `NODE_ENV=production` y `DEMO_MODE` no es `true`; sale con un mensaje claro y código distinto de 0. Muestra en consola la base de datos de destino (sin la contraseña de la URL).
4. **Comandos:** `npm run db:seed` (y `npx prisma db seed`, configurado en `prisma.config.ts`). Variables opcionales en `.env.example`: `DEMO_MODE` y `DEMO_PASSWORD` (decisión 1).

**Documentación**
5. **`docs/DEMO.md`:** requisitos, cómo cargar y restablecer la demo, la cuenta demo, qué muestra cada pantalla hoy y qué mostrará cuando exista, un **guion de presentación** de 5 minutos y cómo dejar una base limpia (sin datos demo).
6. README: el comando del seed en "Cómo levantarlo en local".

**Frontend:** sin cambios (el header sigue con "Mi tienda" hasta 1B-1, decisión 4.a de 0D-1).

## Seguridad y privacidad
- Datos **ficticios**: nombres comunes y correos en un dominio reservado (`.example`, RFC 2606) que no puede recibir correos.
- La contraseña demo no es real ni se reutiliza; en DEMO.md queda claro que es solo para entornos locales o de demostración.
- El seed nunca corre en producción sin `DEMO_MODE=true`, y nunca borra datos fuera de la tienda demo.
- Los logs del seed no muestran la contraseña ni la URL completa de la BD.

## Riesgos
- **Fechas relativas y zona horaria:** "hoy" debe ser el día de Chile (`America/Santiago`), no el de UTC; si no, de noche los montos caerían en el día equivocado. Se fija la zona y se prueba.
- **Borrar al restablecer:** un error podría borrar datos ajenos. El borrado filtra siempre por la tienda demo y hay una prueba con otra tienda que no debe cambiar.

## Criterios de aceptación
1. `npm run db:seed` sobre una BD migrada deja la usuaria, la tienda, las 3 categorías, los 6 productos con su inventario, los 6 pedidos activos y 8 semanas de historial.
2. Correrlo dos veces no duplica nada y deja los mismos datos (decisión 2).
3. Los totales de los últimos 7 días son exactamente $32.000 … $45.000 (suma $285.000) y todos los días anteriores están entre $32.000 y $50.000.
4. Stock bajo = Torta de chocolate y agotado = Sopaipillas (RB-03); los estados de los pedidos activos son los de P6.
5. Con `NODE_ENV=production` y sin `DEMO_MODE=true` el seed termina con error y no escribe nada.
6. Otra tienda y otro usuario existentes no cambian al correr el seed.
7. Con la cuenta demo se entra a la app (E2E) y el dashboard saluda a María.
8. `docs/DEMO.md` permite a otra persona cargar la demo y presentar siguiendo el guion.
9. **Calidad:** lint, typecheck, pruebas, build y `npm audit` limpios en backend y frontend; E2E en verde; CI en verde.

## Plan de pruebas
- **Integración (Vitest + PostgreSQL de pruebas):** siembra completa (conteos y montos exactos), idempotencia (dos corridas, mismos conteos y totales), protección en producción, aislamiento (otra tienda intacta), contraseña válida para la política de 0C-1, zona horaria (montos por día de Chile).
- **Unitarias:** generador determinista del historial (totales por día, canales, ranking).
- **E2E:** login con la cuenta demo → dashboard "Hola, María González".
- **En vivo:** sembrar la BD local, entrar con la cuenta demo y revisar con `psql`/Prisma Studio que los datos calcen.

## Fuera de alcance
- Pantallas que mostrarán estos datos: catálogo (2A-1), inventario (2B-1), dashboard (2C-1), pedidos (3A-1), reportes (3C-1).
- Imágenes de producto (Cloudinary, D-05), pagos y suscripción pagada (Sprint 4).
- Usuarios `admin_plataforma` y más tiendas demo (Sprint 4 y piloto 5C-1).
- Mostrar el nombre de la tienda en el header (1B-1).

## Decisiones para aprobar
1. **Cuenta demo:**
   - **a)** **Correo `maria@donarosa.example` y una contraseña de demo fija** que cumple la política de 0C-1, escrita en `docs/DEMO.md`; se puede cambiar con `DEMO_PASSWORD`. *(Recomendada: cualquiera del equipo entra sin configurar nada; el seed no corre en producción sin `DEMO_MODE`, y en una demo pública se usa `DEMO_PASSWORD` con el acceso guardado fuera del repositorio, estándar §13.)*
   - **b)** Sin contraseña por defecto: `DEMO_PASSWORD` es obligatoria y nunca se escribe en el repositorio. Más estricto, pero cada persona debe configurarla antes de ver la demo.
2. **Qué hace el seed si la demo ya existe:**
   - **a)** **Restablece la tienda demo**: borra los datos de esa tienda (pedidos, productos, inventario, categorías, sesiones de María) y los vuelve a crear, siempre igual. *(Recomendada: la demo vuelve a su estado inicial después de probar cosas, y cumple "cómo restablecer" de `LINEAR_ESTRUCTURA`.)*
   - **b)** Solo crea lo que falta y conserva lo que se haya cambiado. Más conservador, pero la demo se va "ensuciando" y no hay forma simple de volver al estado inicial.
3. **Fechas del historial y de los pedidos:**
   - **a)** **Relativas al día en que se corre** (zona de Chile): los pedidos activos son de hoy y los 7 montos de P7 son los últimos 7 días, terminando hoy. *(Recomendada: el dashboard siempre tiene "ventas de hoy" y reportes "últimos 7 días" siempre muestra los montos del mockup; para refrescar basta volver a correr el seed.)*
   - **b)** Fechas fijas (una semana de 2026). Reproducible al día, pero con el paso del tiempo la demo muestra "Ventas hoy $0" y reportes vacíos.
4. **Códigos de los pedidos** (D-04 menciona #001–#006, que en el mockup son los más recientes):
   - **a)** **Correlativos en orden de fecha**: el historial usa los primeros números y los 6 pedidos activos los últimos (p. ej. #0371–#0376), como numeraría un sistema real. *(Recomendada: ajusta solo la numeración literal de D-04; en la lista de pedidos los números bajan al ir hacia atrás en el tiempo.)*
   - **b)** **Mantener #001–#006** para los pedidos activos y numerar el historial desde #007, aunque sea más antiguo. Fiel al texto del mockup, pero los pedidos viejos tendrían números mayores que los nuevos.
5. **Totales de los pedidos activos** (en P6 no calzan con los precios: "2 marraquetas $12.000" a $1.500 c/u; la BD exige `subtotal = cantidad × precio`):
   - **a)** **Mantener los productos y cantidades del mockup y calcular el total**: Juan $3.000, Ana $12.000 y Luis $5.400 (P6: $12.000, $35.000 y $6.000); Carmen $23.000, Pedro $7.000 y María Torres $4.800 calzan con P6. *(Recomendada: coherente con D-04, "los contadores se calculan desde los datos".)*
   - **b)** Mantener los totales del mockup y ajustar las cantidades (p. ej. 8 marraquetas para $12.000). Los montos calzan, pero la descripción del pedido ya no.

> **Detención:** decisiones aprobadas.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín: **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Cuenta demo `maria@donarosa.example` con contraseña fija documentada en `docs/DEMO.md`; `DEMO_PASSWORD` la reemplaza.
2. Si la demo existe, el seed la restablece completa (solo la tienda demo y su usuaria).
3. Fechas relativas al día en que se corre, en hora de Chile.
4. Códigos de pedido correlativos por fecha; los 6 pedidos activos llevan los últimos números (ajusta la numeración literal de D-04).
5. Pedidos activos con los productos y cantidades de P6 y totales calculados desde los precios.

## Resultado
Implementada el 2026-12-17 en `pedro/0e-1-seed-demo` (issue #12); revisión manual de Pedro OK; PR #13, aprobado y mergeado el 2026-12-17. Los 9 criterios se cumplen:

| # | Cómo se verifica |
|---|---|
| 1 | Integración: siembra completa con conteos exactos (1 usuaria, 1 tienda, 3 categorías, 6 productos con inventario y movimiento de entrada, 6 pedidos activos de hoy y 8 semanas de historial). En la BD local: 292 pedidos, activos #0287–#0292. |
| 2 | Integración: dos corridas dejan los mismos conteos y totales; si se cambian precios, se borran pedidos o se bloquea la cuenta, volver a correrlo deja la demo como al inicio. Corrido 3 veces en la BD local (`npm run db:seed` y `npx prisma db seed`). |
| 3 | Unitarias e integración: los últimos 7 días (hora de Chile) suman $32.000 … $45.000 = $285.000; los días anteriores están entre $32.000 y $50.000; la semana anterior suma $241.500. Verificado también por SQL en la BD local. |
| 4 | Integración: stock bajo = Torta de chocolate (3/5), agotado = Sopaipillas (0/20); estados de los pedidos activos como en P6 y totales calculados (decisión 5). |
| 5 | Integración: `assertSeedAllowed` rechaza `NODE_ENV=production` sin `DEMO_MODE=true`, y el CLI real (`prisma/seed.ts`) termina con código distinto de 0 sin escribir. |
| 6 | Integración: otra tienda y otro usuario quedan intactos; si el slug o el correo demo pertenecen a otra cuenta, el seed se niega en vez de borrarla. |
| 7 | E2E (`demo.spec.ts`): login con la cuenta demo → "Hola, María González" → Mi cuenta muestra su correo. En vivo (5173 → API en 3000): login de María y dashboard, consola sin errores ni warnings. |
| 8 | [`docs/DEMO.md`](../../DEMO.md): cargar y restablecer, cuenta, contenido, qué muestra cada pantalla hoy y después, guion de 5 minutos y cómo dejar una base sin datos demo. |
| 9 | Backend: lint, typecheck, 125 pruebas y build limpios; `npm audit` sin hallazgos. Frontend: lint + check-tokens, typecheck limpios; E2E 41/41; `npm audit --omit=dev --audit-level=high` (el de la CI) sin hallazgos. |

**Ajustes durante la implementación**
- **Historial:** 8 semanas de 4–9 pedidos diarios generan ~290 pedidos con un generador con semilla fija (reproducible); los montos exactos de cada día se completan con panes y empanadas en múltiplos de $100. Las Sopaipillas no se usan como relleno para que el ranking de P7 se mantenga (Marraqueta primero).
- **Sesión del seed:** el seed registra a María con `AuthService` (misma política de contraseña que 0C-1) y luego borra la sesión que crea el registro; el TTL de esa sesión es de 365 días para cumplir `sesiones_expiracion_chk` con relojes fijos de prueba.
- **E2E:** el `global-setup` siembra la BD de pruebas, así la cuenta demo existe en cada corrida.
- **Salida del CLI:** los mensajes del seed van a `stderr` (`console.error`), porque la regla de lint solo permite ese método; el CLI muestra a qué host y BD escribe antes de sembrar.
- **Seed de Prisma:** además de `npm run db:seed`, `prisma.config.ts` declara el seed, así funciona `npx prisma db seed`.
