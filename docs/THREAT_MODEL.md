# Modelo de amenazas (breve, N2) y clasificación de datos — DigitalizaTuPyme

**Estado:** Fase 0 (decisiones adoptadas 2026-12-16) · **Fecha:** 2026-12-16 · Se actualiza en cada iteración que agrega superficie (auth, archivos, pagos, vitrina).

## 1. Clasificación de datos

| Clase | Datos (tabla) | Sensibilidad | Protección | Retención |
|---|---|---|---|---|
| Credenciales | `usuarios.password_hash`, refresh tokens (hash) | Crítica | bcrypt ≥ 12; refresh hasheado y rotatorio; nunca en logs ni respuestas | Mientras exista la cuenta; las sesiones expiran a los 7 días |
| Identificación del emprendedor | `usuarios` (nombre, correo, teléfono), `tiendas` (WhatsApp) | Personal (Ley 19.628) | Acceso solo del dueño; DTO mínimos; TLS; consentimiento RB-08 | Hasta la eliminación de la cuenta; luego se anonimiza |
| Datos del cliente final | `ventas.cliente_nombre`, `cliente_email`, `cliente_telefono` | Personal de terceros | Visible solo para la tienda dueña del pedido; aviso de privacidad en la vitrina | Mientras la tienda exista; se anonimiza al eliminar la tienda |
| Comerciales | productos, inventario, pedidos, reportes | Confidencial del negocio | BOLA por `tienda_id` | Vida de la tienda |
| Pagos | `pagos` (pasarela, referencia externa, monto, estado) | Financiera (sin datos de tarjeta) | Solo backend; webhooks firmados; auditoría | 6 años (respaldo tributario; a confirmar con Rodrigo) |
| Soporte y NPS | `tickets_soporte`, `encuestas_nps` | Personal + opinión | Tienda dueña y `admin_plataforma` | 2 años |
| Auditoría y logs | registro de auditoría, logs de pino | Interno | Sin secretos ni datos personales completos; acceso del equipo técnico | Logs 30 días; auditoría 1 año |
| Públicos | vitrina (productos publicados, logo, colores), imágenes en Cloudinary | Pública | URL pública intencional (D-05) | Hasta que se despublica o borra |

## 2. Activos
Cuentas de emprendedores · datos de clientes finales · integridad de stock, pedidos y montos · flujo de pago de suscripciones · secretos (JWT, pasarelas, Cloudinary, BD) · disponibilidad (meta 99,5 %) · reputación ante una brecha (riesgo R2 del entregable).

## 3. Actores y límites de confianza
- **Actores:** emprendedor autenticado · cliente final anónimo · `admin_plataforma` · atacante externo (bots, credential stuffing) · emprendedor malicioso que intenta leer otra tienda · proveedores (pasarelas, Cloudinary).
- **Límites:** navegador ↔ Vercel (TLS) · Vercel ↔ API Railway (rewrite TLS) · API ↔ PostgreSQL (red privada de Railway) · pasarelas → webhook de la API (Internet, firmado) · navegador → Cloudinary (subida firmada).

## 4. Amenazas por componente (STRIDE) y controles

| Componente | Amenaza | STRIDE | Control |
|---|---|---|---|
| Login y registro | Fuerza bruta, credential stuffing, enumeración de correos | S, I | Rate limit por IP (registro 5/h, login 10/15 min) + bloqueo progresivo por cuenta en la BD (1, 5, 15, 30 min), mensajes genéricos en el login con tiempo de respuesta igualado, bcrypt, contraseñas comunes rechazadas (0C-1). El registro sí indica un correo ya usado (409, decisión 2.a de 0C-1), acotado por el límite por IP |
| Sesión | Robo de token por XSS; reutilización del refresh; CSRF | S, E | Access en memoria (15 min); refresh opaco HttpOnly con SameSite=Strict, guardado como HMAC, rotatorio y con detección de reutilización (revoca todas las sesiones); `Origin` verificado en refresh y logout; máximo 5 sesiones; CSP estricta (0C-1) |
| API de la tienda | Acceso a recursos de otra tienda (BOLA/IDOR) | I, T | Filtro por `tienda_id` en cada repositorio; 404 en ajenos; test negativo por endpoint |
| API de la tienda | Exposición excesiva (campos internos) | I | DTO explícitos con `select`; test que recorre los GET |
| Vitrina pública | Spam de pedidos, sobreventa | D, T | Rate limit por IP, validación de stock al crear y revalidación en transacción al despachar (D-21), tamaño de payload |
| Formularios | XSS almacenado (descripciones, nombres) | T, E | Escape por defecto de Vue, sin `v-html`, validación zod, CSP |
| Subida de imágenes | Archivos maliciosos o enormes | T, D | Firma de corta vida, tipo y tamaño máximos, transformación en Cloudinary |
| Pagos y webhooks | Webhook falso, doble conciliación, manipulación del monto | S, T, R | Firma verificada, idempotencia por referencia externa, monto desde el servidor (nunca desde el cliente), auditoría |
| Límites del plan | Saltar el límite de productos desde la API | E | RB-01 validada en el servidor |
| Configuración | Secretos filtrados en el repo, el bundle o los logs | I | `.env` no versionado, sin secretos en `VITE_*`, config validada al arrancar, logs sin secretos, `npm audit` en CI |
| Infraestructura | Caída del proveedor, pérdida de datos | D | Backups diarios con restauración probada, UptimeRobot, vuelta atrás por redeploy |
| Auditoría | Repudio de cambios de plan, stock o estado | R | Registro de auditoría con actor, fecha, antes/después y motivo |

## 5. Riesgos residuales (aceptados en N2)
- Sin verificación de correo en el MVP (D-23): posibles cuentas falsas; se mitiga con rate limiting.
- Sin MFA (no exigido en N2).
- Sobreventa posible desde la vitrina: el stock no se reserva al crear el pedido, solo se descuenta al despachar (D-21 c); el emprendedor lo detecta al despachar.
- Dependencia de dos PaaS; el SLA del plan gratuito puede no garantizar 99,5 % (riesgo R1 del entregable).
- Imágenes de catálogo con URL pública permanente (intencional, D-05).
- Cumplimiento de la Ley 19.628 y de su reforma (Ley 21.719): los textos legales y la evaluación formal dependen del equipo (Rodrigo), no de la IA.
