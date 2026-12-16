# ADR-0001 — Monolito modular sobre PaaS (Vercel + Railway)
**Estado:** Propuesta · **Fecha:** 2026-12-16 · **Aprobó:** pendiente (Pedro San Martín)

## Contexto
DigitalizaTuPyme es un MVP académico N2 construido por 3 personas (2 técnicas), con una meta de disponibilidad ≥ 99,5 % y presupuesto mínimo. El entregable y el diagrama de arquitectura ya fijan Vercel para el frontend y Railway para el backend y PostgreSQL. La carga esperada del piloto es de 20 a 50 tiendas (Gantt, fase 3), y la proyección a 12 meses es de 1.000 usuarios.

## Opciones consideradas
1. **Monolito modular** (una API Express con módulos por dominio) sobre **PaaS** (Vercel + Railway).
2. Monolito en una **VM propia** (Lightsail / VPS) con Docker Compose y Caddy (receta del estándar §15.2).
3. **Microservicios** (auth, catálogo, pedidos y pagos por separado) en contenedores gestionados.

## Decisión
Opción 1: **una sola API** (`backend/`) organizada en módulos de dominio (`auth`, `stores`, `catalog`, `inventory`, `orders`, `reports`, `payments`, `support`, `storefront`), una sola BD PostgreSQL gestionada y un frontend estático en Vercel con rewrite `/api/*` hacia Railway.

## Motivos
- **Simplicidad (P10):** un proceso, un despliegue y una BD. Las transacciones entre pedido, stock y pago son locales (sin sagas).
- **Operación mínima:** TLS, CDN, backups de BD, despliegue desde Git y previews por PR incluidos; no hay servidor que parchear (frente a la opción 2).
- **Costo:** planes gratuitos o de bajo costo, en línea con el abastecimiento del entregable (§5.1.2).
- **Escala suficiente:** el volumen del piloto y de 12 meses cabe holgado en una instancia. Los módulos permiten extraer un servicio más adelante si se demuestra la necesidad (opción 3 descartada por ahora).

## Consecuencias
- **Beneficios:** menor tiempo hasta producción, CI/CD simple y un solo lugar para reglas RB-xx, auditoría y autorización.
- **Costos:** dependencia de dos proveedores PaaS y límites de sus planes (ciclos de suspensión o créditos de Railway).
- **Riesgos:** cookie entre dominios (mitigado con el rewrite, D-24); jobs programados atados al cron de Railway; vuelta atrás vía "redeploy" del commit anterior y restauración de backup, que debe probarse antes de producción (5B-1).
