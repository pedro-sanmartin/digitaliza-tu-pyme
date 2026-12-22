# Plan de sprints — DigitalizaTuPyme

**Iteración actual:** 5B-3 · Cierre del Sprint 5 (🔍 en revisión: PR #59 desde `pedro/5b-3-cierre-sprint-5`, issue #58; spec aprobada 2026-12-22)
**Estados:** ⬜ Pendiente · 📝 Spec en borrador · ✅ Spec aprobada · 🔨 En implementación · 🔍 En revisión (PR abierto) · 🟢 Aprobada (PR #N, fecha)
**Sprints:** 2 semanas (entregable §5.1.2). Los sprints 0 a 5 cubren las semanas 1 a 4 de la Carta Gantt ("Configuración y desarrollo final del MVP") extendidas según la capacidad real; las fases 2 y 3 del Gantt (lanzamiento y beta) empiezan después del Sprint 5.
**Responsables:** toda la implementación (frontend, backend, base de datos, CI y despliegue) la hacen Pedro + IA (aclarado por Pedro el 2026-12-17). La IA ejecuta; Pedro aprueba specs y PR. Los textos legales y los insumos de negocio no los inventa la IA: se piden a Pedro. **Desde el 2026-12-21** (indicación de Pedro): la IA avanza de forma automatizada y basta con una demo funcional; lo que no sea posible sin intervención de Pedro (credenciales o cuentas externas) queda como demo.

---

## Fase 0 · Arranque
| ID | Iteración | Estado |
|---|---|---|
| F0 | Clasificación, STACK, ADR, reglas, PLAN, tarjetas, README, `.env.example`, CI y threat model (rama `pedro/fase-0-arranque`) | 🟢 Aprobada (PR #1, 2026-12-16) |

## Sprint 0 · Base técnica
| ID | Iteración | Pantallas / RB | Responsable | Estado |
|---|---|---|---|---|
| 0A-1 | Sistema de diseño y componentes `shared/` del frontend (página `/design-system`, ESLint, Vitest, Playwright, `@lucide/vue`) | tokens del design system | Pedro + IA | 🟢 Aprobada (PR #3, 2026-12-17) |
| 0B-1 | Inicializar backend Express + TS + Prisma con la migración del ER completo, health, errores RFC 7807 y logs | ER, RB-06, RB-07 | Pedro + IA | 🟢 Aprobada (PR #5, 2026-12-17) |
| 0C-1 | Autenticación backend: registro con consentimiento, login, refresh rotatorio, logout, rate limiting | RB-08 | Pedro + IA | 🟢 Aprobada (PR #7, 2026-12-17) |
| 0C-2 | Sesión en el frontend: cliente HTTP, store de sesión en memoria, TanStack Query, guardias de ruta, login | RB-08 | Pedro + IA | 🟢 Aprobada (PR #9, 2026-12-17) |
| 0D-1 | Layouts: shell de tienda (header, bottom nav móvil y navegación de escritorio), shell público y 404 | — | Pedro + IA | 🟢 Aprobada (PR #11, 2026-12-17) |
| 0E-1 | Seed demo idempotente "Panadería Doña Rosa" + `docs/DEMO.md` | D-04 | Pedro + IA | 🟢 Aprobada (PR #13, 2026-12-17) |

## Sprint 1 · Landing y onboarding
| ID | Iteración | Pantallas / RB | Responsable | Estado |
|---|---|---|---|---|
| 1A-1 | Landing y registro (pantalla 1) con consentimiento y enlaces a Términos y Privacidad | P1 · RB-08 | Pedro + IA | 🟢 Aprobada (PR #15, 2026-12-17) |
| 1B-1 | API de tienda y onboarding: crear tienda, slug, guardado parcial y plan gratuito por defecto | RB-05, RB-06 | Pedro + IA | 🟢 (PR #17, 2026-12-17) |
| 1B-2 | Onboarding de 4 pasos en el frontend (pantalla 2 + pasos 2–4: logo y colores, primer producto, método de pago; D-22) | P2 · RB-05 | Pedro + IA | 🟢 (PR #19, 2026-12-17) |

## Sprint 2 · Catálogo, inventario y dashboard
| ID | Iteración | Pantallas / RB | Responsable | Estado |
|---|---|---|---|---|
| 2A-1 | API del catálogo: CRUD, categorías, firma de imágenes en Cloudinary, publicar, filtros, "Más vendidos" y límite del plan | P4 · RB-01, RB-03, RB-07 | Pedro + IA | 🟢 (PR #21) |
| 2A-2 | Pantalla del catálogo (P4): lista con filtros en la URL, formulario con foto, categorías y "N de 100 productos usados" | P4 · RB-01 | Pedro + IA | 🟢 (PR #23) |
| 2B-1 | API de inventario: stock y resumen por estado, reponer, corregir, mínimo, movimientos, alertas y exportación CSV | P5 · RB-03 | Pedro + IA | 🟢 (PR #25) |
| 2B-2 | Pantalla de inventario (P5): KPIs, filtro en la URL, tabla y tarjetas, reponer y corregir, historial, campana de alertas y exportar | P5 · RB-03 | Pedro + IA | 🟢 (PR #27) |
| 2C-1 | Dashboard principal: KPIs del día, accesos rápidos, ventas de la semana y últimos pedidos | P3 | Pedro + IA | 🟢 (PR #29) |

> El dashboard va al final del sprint porque agrega datos de catálogo, inventario y pedidos. Antes del Sprint 3 muestra los pedidos del seed.

## Sprint 3 · Pedidos, vitrina y reportes
| ID | Iteración | Pantallas / RB | Responsable | Estado |
|---|---|---|---|---|
| 3A-1 | API de pedidos: lista por estado con indicadores, detalle, transiciones de RB-04, descuento de stock al despachar (D-21), cancelación con motivo y pedido manual con código correlativo | P6 · RB-04, D-21 | Pedro + IA | 🟢 (PR #31) |
| 3A-2 | Pantalla de pedidos (P6): indicadores, filtro en la URL, tabla y tarjetas, diálogo de detalle con sus acciones y "Nuevo pedido" | P6 · RB-04 | Pedro + IA | 🟢 (PR #33) |
| 3B-1 | API de la vitrina pública (módulo `storefront`, D-09): tienda y productos publicados, y pedido web sin cuenta con límite por IP y campo trampa | RB-04, RB-06, RB-07 · D-09 | Pedro + IA | 🟢 (PR #35) |
| 3B-2 | Pantalla de la vitrina `/t/:slug`: productos, carrito, formulario con nota de privacidad, confirmación con aviso por WhatsApp y enlace para compartirla | RB-08 · D-09 | Pedro + IA | 🟢 (PR #37) |
| 3C-1 | API de reportes de ventas: totales, ticket promedio, más vendidos, serie, comparación y canales por plan (D-08), y exportación CSV auditada (D-14) | P7 · RB-07 · D-08, D-14 | Pedro + IA | 🟢 (PR #39) |
| 3C-2 | Pantalla de reportes (P7): período, indicadores, gráfico, ranking, canales, lo avanzado bloqueado en el plan gratuito, exportar, imprimir a PDF y compartir resumen por WhatsApp; auditoría de la exportación del inventario | P7 · D-08, D-13, D-14 | Pedro + IA | 🟢 (PR #41) |

## Sprint 4 · Suscripciones, pagos sandbox y soporte
| ID | Iteración | Pantallas / RB | Responsable | Estado |
|---|---|---|---|---|
| 4A-1 | Planes y suscripciones freemium: límites, upgrade, vencimiento y job diario | RB-01, RB-02 | Pedro + IA | 🟢 (PR #43) |
| 4B-1 | Pago de la suscripción con WebPay Plus (integración) y conciliación | RB-02, D-11 | Pedro + IA | 🟢 (PR #45) |
| 4C-1 | Pago de la suscripción con Mercado Pago (sandbox) y webhook firmado e idempotente | RB-02, D-11 | Pedro + IA | 🟢 (PR #47) |
| 4D-1 | Mi cuenta (`/cuenta`), tickets de soporte, bandeja de `admin_plataforma`, encuesta NPS y derechos sobre mis datos | D-10, D-18, RB-08 | Pedro + IA | 🟢 (PR #49) |

## Sprint 5 · QA, despliegue y piloto
| ID | Iteración | Pantallas / RB | Responsable | Estado |
|---|---|---|---|---|
| 5A-1 | QA integral: acceso cruzado, seguridad, accesibilidad, rendimiento (20× piloto) y `docs/QA_MVP.md` | todas | Pedro + IA | 🟢 (PR #51, 2026-12-21) |
| 5A-2 | **Ajustes visuales antes de publicar** (agregada por Pedro el 2026-12-21): los cambios que Pedro indica uno a uno, en una sola rama y un solo PR | según los ajustes | Pedro + IA | 🟢 (PR #53, 2026-12-21) |
| 5B-1 | **Demo lista para publicar y con datos** (5B-1 y 5C-1 juntas, aprobado por Pedro el 2026-12-21): configuración de despliegue Vercel + Railway, Sentry, UptimeRobot, GA4 con consentimiento y backups con `deploy/README.md` paso a paso (se publica con las cuentas Hobby de Pedro, revisadas el 2026-12-21), más 20 tiendas de ejemplo con ventas y la medición inicial de KPIs sobre ellas | KPIs | Pedro + IA | 🟢 (PR #55, 2026-12-22) |
| 5B-2 | **Manual actualizado tras publicar y restablecimiento nocturno de la demo** (aprobado por Pedro el 2026-12-22): la demo quedó publicada en https://digitalizatupyme.vercel.app; el manual refleja los cambios de Railway (PostgreSQL 18 por defecto, fin de `railway.json`, base sin URL pública) y un job restablece la demo cada noche | — | Pedro + IA | 🟢 (PR #57, 2026-12-22) |
| 5B-3 | **Cierre del Sprint 5** (aprobado por Pedro el 2026-12-22): solo documentación; registra el job `job-demo` creado en Railway tras el merge de 5B-2, el Sprint 5 completo, lo opcional que necesita cuentas de Pedro y lo que sigue | — | Pedro + IA | 🔍 (PR #59) |

> **Sprint 5 completo (2026-12-22, 5B-3).** La demo está publicada en https://digitalizatupyme.vercel.app (Vercel) con la API en https://digitalizatupyme-api.up.railway.app (Railway, PostgreSQL 17). Tiene la Panadería Doña Rosa y 20 tiendas de ejemplo. Tres jobs programados la mantienen: vencimiento de planes, conciliación de pagos y restablecimiento de la demo cada noche. Cómo se opera: `deploy/README.md`, `docs/DEMO.md` y `database/README.md`.
>
> **Opcional, necesita cuentas o insumos de Pedro** (la demo funciona sin esto):
> - UptimeRobot, para medir la disponibilidad (KPI ≥ 99,5 %);
> - Sentry, para los errores de la demo publicada;
> - GA4, para las visitas y la activación;
> - correo, WhatsApp y redes del pie de la landing;
> - Términos y Privacidad definitivos, que hoy son textos de demostración (D-27).
>
> UptimeRobot, Sentry y GA4 se configuran según `deploy/README.md` §3, y el contacto según §2, sin cambiar código. Los textos legales definitivos reemplazan el contenido de `frontend/src/features/legal/content/` en una iteración propia.
>
> **Lo que sigue: fases 2 y 3 del Gantt (lanzamiento y beta).** Ya no son de desarrollo: emprendedores reales, pagos reales (Transbank y Mercado Pago en producción) y KPIs medidos con tiendas reales. Necesitan decisiones y cuentas de Pedro; se planifican cuando Pedro lo decida.

> **Bloqueo de 5B-1 (resuelto el 2026-12-21):** Términos y Privacidad se publican con textos de demostración y aviso visible (D-27), y el footer de la landing sin contacto ni redes hasta que se definan sus variables (decisión 2a de 5B-1).

---

## Mapa criterio de aceptación → iteración

### Pantallas (mockups)
| # | Pantalla (`docs/mockups/`) | Criterios clave | Iteración |
|---|---|---|---|
| P1 | Landing (`digitalizatupyme_landing_page.html`) | Hero, beneficios, testimonio, registro con correo, contraseña y consentimiento; soporte por WhatsApp | 1A-1 (+0C-1, 0C-2) |
| P2 | Onboarding paso 1 (`onboarding_paso_1.html`) | Nombre, rubro, WhatsApp +56, "Guardar y continuar después", 4 pasos | 1B-1, 1B-2 |
| P3 | Dashboard (`dashboard_principal.html`) | Saludo, ventas de hoy y variación, pedidos pendientes, productos usados/límite, alertas de stock, accesos rápidos, gráfico semanal, últimos pedidos | 2C-1 |
| P4 | Catálogo (`cat_logo_de_productos.html`) | Búsqueda, filtros (Disponible, Stock bajo, Agotado, Más vendidos), uso del plan "N de 100", editar y eliminar, agregar | 2A-1, 2A-2 |
| P5 | Inventario (`gesti_n_de_inventario.html`) | Banner de stock bajo, KPIs, filtro por estado, tabla/tarjetas con stock actual y mínimo, reponer, exportar, configurar alertas | 2B-1, 2B-2 |
| P6 | Pedidos (`gesti_n_de_pedidos.html`) | KPIs por estado, filtros, acciones Aceptar / Marcar despachado / Marcar entregado / Ver detalle, nuevo pedido | 3A-1 (API) y 3A-2 (pantalla) |
| P7 | Reportes (`reportes_de_ventas.html`) | Rango (7 días), ventas totales con variación, pedidos completados, ticket promedio, más vendido, gráfico semanal, ranking, canales, exportar y compartir | 3C-1, 3C-2 |
| — | Barra inferior (Inicio, Productos, Pedidos, Mi cuenta) | Presente en P3–P7 | 0D-1 (+4D-1 para Mi cuenta) |

### Reglas de negocio
| RB | Iteración que la implementa | Iteraciones que la prueban |
|---|---|---|
| RB-01 límite del plan gratuito | 2A-1 (bloqueo) · 4A-1 (planes) | 2A-1, 4A-1, 5A-1 |
| RB-02 Plan Emprendedor $9.990 | 4A-1 · 4B-1 · 4C-1 | 4B-1, 4C-1 |
| RB-03 stock bajo | 2B-1 (y 3A-1 al despachar) | 2B-1, 2C-1, 3A-1 |
| RB-04 estados del pedido | 3A-1 | 3A-1, 3B-1, 3B-2 |
| RB-05 onboarding de 4 pasos | 1B-1 · 1B-2 | 1B-2 |
| RB-06 slug único | 0B-1 (índice) · 1B-1 | 1B-1, 3B-1, 3B-2 |
| RB-07 precios en CLP | 0B-1 (tipos) · 2A-1 | 2A-1, 3C-1 |
| RB-08 consentimiento Ley 19.628 | 0C-1 · 1A-1 | 0C-1, 1A-1, 5A-1 |

### KPIs del entregable (cómo los mide el sistema)
| KPI | Meta | Dato que lo habilita | Iteración |
|---|---|---|---|
| Tasa de activación | ≥ 60 % | Tiendas con los 4 pasos completos (`tiendas.estado_onboarding`) y ≥ 1 producto publicado (D-22) / tiendas registradas + eventos GA4 `onboarding_*` | 1B-1, 1B-2, 5B-1 |
| Conversión freemium | ≥ 10 % | `suscripciones` pagadas / tiendas activas en plan gratuito, por mes | 4A-1, 4B-1, 4C-1 |
| NPS | > 40 | `encuestas_nps` (puntaje 0–10) + cálculo (% promotores − % detractores) | 4D-1 |
| Disponibilidad | ≥ 99,5 % | UptimeRobot sobre `/health/live` y la home | 5B-1 |
| Calidad técnica | carga < 3 s en 4G · Lighthouse > 90 · bundle < 200 KB gz · endpoints < 500 ms · cobertura ≥ 70 % · 0 bugs críticos | Lighthouse, Vitest, pruebas de carga y Sentry | 5A-1 (y medición continua desde 0A-1) |
| CAC < $5.000 | — | Fuera del sistema (planilla de marketing de Rodrigo) | — |

---

## Bugs
| ID | Descripción | Iteración origen | Corregido en | Estado |
|---|---|---|---|---|
| — | — | — | — | — |
