# DigitalizaTuPyme — Monorepo

Plataforma web para que microemprendedores chilenos digitalicen su negocio
en 30 minutos, sin conocimientos técnicos.

Proyecto de Especialidad Profesional (PEP801) — AIEP.
Integrantes: Pedro San Martín, Rómulo Alcaino, Rodrigo Lara.

## Estructura del proyecto

| Carpeta | Rol | Responsable |
|---------|-----|-------------|
| `frontend/` | Aplicación Vue 3 + Vite + TypeScript | Pedro San Martín |
| `backend/`  | API REST Node.js + Express + TypeScript | Rómulo Alcaino |
| `database/` | Esquemas, migraciones y seeds de PostgreSQL | Rómulo Alcaino |

## Stack técnico (coherente con el Entregable II)

- **Frontend:** Vue 3 (Composition API), Vite, TypeScript, diseño mobile-first.
- **Backend:** Node.js, Express, APIs RESTful, JWT, bcrypt.
- **Base de datos:** PostgreSQL (usuarios, tiendas, productos, inventarios, ventas, pedidos, pagos, suscripciones).
- **Integraciones:** WebPay (Transbank), Mercado Pago.
- **Despliegue:** Vercel (frontend), Railway (backend + BD).
- **Observabilidad:** Sentry, UptimeRobot, Google Analytics.

## Cómo ejecutar (local)

```bash
# Frontend
cd frontend && npm install && npm run dev

# Backend
cd backend && npm install && npm run dev