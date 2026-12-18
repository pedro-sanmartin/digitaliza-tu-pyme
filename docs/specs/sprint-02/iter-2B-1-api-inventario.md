# Sprint 02 · Iteración 2B-1 — API de inventario
**Estado:** ✅ Spec aprobada (2026-12-18, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #24 · **Rama:** `pedro/2b-1-api-inventario`, creada desde `main` después del merge de 2A-2 (PR #23)
**Referencias:** RB-03, RB-07 · D-14, D-17 · mockup P5 (`gesti_n_de_inventario.html`) · `LINEAR_ESTRUCTURA` [2B-1] · spec 2A-1 (API del catálogo) · `.cursorrules` §5, §8 · perfil API
---

## Objetivo
Que el emprendedor **sepa cuánto le queda de cada producto y lo mantenga al día**: ver el stock con sus alertas, reponer, corregir tras un conteo, ajustar el mínimo, revisar los movimientos y exportar el inventario. La pantalla P5 llega en 2B-2 (decisión 1).

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero ver de un vistazo qué productos tienen poco stock o están agotados.
- **Como emprendedor/a**, quiero registrar lo que repongo y corregir el stock cuando cuento, sabiendo después qué cambió y por qué.
- **Como emprendedor/a**, quiero bajar mi inventario a Excel.

## Alcance
**Backend** (módulo nuevo `inventory`, por capas). Todas las rutas exigen sesión y rol `admin_tienda`, y operan solo sobre la tienda del usuario: un producto de otra tienda responde **404**, igual que uno inexistente. Sin tienda → 409. Sin migración: el esquema ya tiene `inventarios` y `movimientos_inventario` con sus CHECK (entrada/salida > 0; ajuste ≠ 0).

1. **`GET /api/v1/inventory`**:
   - **Query:** `estado` (`todos` · `disponible` · `stock_bajo` · `agotado`), `buscar` (nombre o SKU, sin mayúsculas ni tildes, igual que 2A-1) y `pagina` (de a 20).
   - **Orden:** primero lo urgente (agotado, luego stock bajo, luego disponible); dentro de cada estado, por nombre.
   - **`items`:** id del producto, nombre, SKU, imagen, publicado, stock (`current`, `minimum`, `status` según RB-03) y fecha de la última actualización.
   - **`summary`** de toda la tienda, sin filtros:
     - `inStock`: productos con al menos 1 unidad (decisión 6);
     - `lowStock`, `outOfStock`, `normal` y `total`;
     - estos números son los contadores de los filtros del mockup ("Todos (6)", "Normal (4)"…).
   - **`pagination`**, igual que en el catálogo.
2. **`GET /api/v1/inventory/alerts`**: para la campana del encabezado (decisión 4; D-17, solo dentro de la app). Devuelve `{ lowStock, outOfStock, total }` y es una consulta liviana.
3. **`POST /api/v1/inventory/{productId}/restock`** — "Reponer" (decisión 2):
   - **Cuerpo:** `quantity`, entero de 1 a 1.000.000, y `reason` opcional, de hasta 160 caracteres.
   - **Efecto:** suma al stock y registra un movimiento `entrada`. Si el resultado pasa de 1.000.000 → 422.
   - **Responde** el ítem actualizado.
4. **`POST /api/v1/inventory/{productId}/adjust`** — "Corregir stock" (decisión 2):
   - **Cuerpo:** `stock`, el valor real (entero ≥ 0), y `reason` obligatorio, de 3 a 160 caracteres (por ejemplo, "Conteo" o "Merma").
   - **Efecto:** registra un movimiento `ajuste` con la diferencia (positiva o negativa). Si el stock ya es ese valor → 422 en `stock`: "Ya tienes N unidades registradas".
5. **`PATCH /api/v1/inventory/{productId}`**: cambia el stock mínimo (`minimumStock`, entero ≥ 0). No registra un movimiento, pero sí queda en la auditoría.
6. **`GET /api/v1/inventory/{productId}/movements`** (decisión 3): los últimos 20 movimientos, del más nuevo al más antiguo, con tipo, cantidad con signo, motivo y fecha. Incluye el resumen del producto.
7. **`GET /api/v1/inventory/export`** (decisión 5; D-14):
   - **Contenido:** CSV con los mismos filtros (`estado`, `buscar`) y **todas** las filas, sin paginar.
   - **Formato:** separado por punto y coma, UTF-8 con BOM y líneas CRLF, para que Excel en español muestre bien las tildes.
   - **Columnas:** Producto; SKU; Stock actual; Stock mínimo; Estado; Visible en la vitrina.
   - **Seguridad:** las celdas que empiezan con `=`, `+`, `-`, `@`, tabulación o retorno de carro se anteponen con `'` (inyección de fórmulas).
   - **Nombre del archivo:** `inventario-AAAA-MM-DD.csv`, en la hora de Chile.
8. **Concurrencia:** reponer y corregir bloquean la fila del inventario (`FOR UPDATE`) dentro de la transacción. Así, dos cambios simultáneos no se pisan y el stock nunca queda negativo (también lo impide el CHECK). Un producto sin fila de inventario (creado antes de 1B-1 o por seed) la obtiene en ese momento con stock 0.
9. **Auditoría** (`.cursorrules` §8):
   - Acciones `inventory.restock`, `inventory.adjust` e `inventory.minimum`.
   - Cada una guarda el valor anterior y el nuevo, el motivo, el actor, la tienda y el correlation id.
10. **Swagger** con los endpoints, y el CSV documentado como `text/csv`.

## Seguridad y privacidad
- **Acceso a recursos ajenos (BOLA):** cada endpoint con id prueba explícitamente con dos tiendas.
- **Validación:** zod en cuerpo, parámetros y query (campos desconocidos se rechazan); cantidades enteras (RB-07).
- **CSV:** protegido contra inyección de fórmulas; no incluye datos personales de clientes.

## Criterios de aceptación
1. Con stock 3 y mínimo 5 el producto aparece como `stock_bajo`; con 0, como `agotado` (RB-03). La lista filtra por estado y busca, el orden pone primero lo urgente y los contadores coinciden con el mockup.
2. "Reponer" suma y registra un movimiento `entrada`; "Corregir" fija el valor y registra un `ajuste` con la diferencia; ambos quedan auditados con su motivo. Corregir sin motivo o al mismo valor → 422.
3. Dos reposiciones simultáneas suman las dos; nunca queda stock negativo.
4. Los movimientos llegan del más nuevo al más antiguo, máximo 20.
5. El CSV abre en Excel con tildes correctas (UTF-8 con BOM, `;`), respeta el filtro y neutraliza fórmulas.
6. La campana devuelve los productos con stock bajo y agotados.
7. Otra tienda → 404; sin sesión 401; `admin_plataforma` 403.
8. **Calidad:** lint, typecheck, pruebas, build y `npm audit` limpios; Swagger; CI en verde; E2E del frontend en verde.

## Plan de pruebas
- **Unitarias:** CSV (BOM, separador, comillas, inyección de fórmulas), parámetros, validación de los cuerpos.
- **Integración (Supertest + PostgreSQL):** criterios 1–7, incluida la carrera de dos reposiciones y un producto sin fila de inventario.
- **En vivo:** los endpoints contra la API de desarrollo con la demo "Panadería Doña Rosa" y Swagger; abrir el CSV.

## Fuera de alcance
- Pantalla P5 y campana (2B-2); descuento de stock al despachar pedidos (3A-1); alertas por correo o push (fuera del MVP, D-17).

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-18 por Pedro San Martín en el chat ("apruebo todo en a"): **1.a · 2.a · 3.a · 4.a · 5.a · 6.a**.
1. Inventario en dos iteraciones: **2B-1 API** y **2B-2 pantalla**.
2. "Reponer" suma con motivo opcional; "Corregir stock" fija el valor con motivo obligatorio; ambos registran un movimiento con la diferencia.
3. Historial por producto: últimos 20 movimientos.
4. Campana en el encabezado con stock bajo + agotados que lleva a Inventario filtrado, además del aviso en pantalla; "Configurar alertas" = editar el mínimo.
5. CSV del filtro actual, con `;` y UTF-8 con BOM.
6. "Productos en stock" = productos con al menos una unidad.

## Resultado
Implementada en la rama `pedro/2b-1-api-inventario` (2026-12-18), revisada manualmente por Pedro (2026-12-18) y mergeada en `main` (PR #25).

**Backend**
- `modules/inventory` por capas (rutas → servicio → repositorio):
  - **Lista:** SQL sobre `productos` con `LEFT JOIN inventarios`, de modo que un producto sin fila de inventario cuenta con stock y mínimo 0. Ordena primero lo urgente (agotado, stock bajo, disponible) y luego por nombre sin tildes. Los contadores salen de una sola consulta con `count(*) FILTER (...)`, y la campana reutiliza esa misma consulta.
  - **Búsqueda:** igual que en el catálogo, reutilizando `searchable`, `likeEscape` y `normalizeSearch` de `products.repository.ts`.
  - **Reponer, corregir y mínimo:** comprueban que el producto sea de la tienda, crean la fila de inventario si falta (`INSERT … ON CONFLICT DO NOTHING`) y la bloquean con `FOR UPDATE` dentro de la transacción. Después, el stock, el movimiento y la auditoría quedan en una sola transacción. Cambiar el mínimo al mismo valor no audita nada.
  - **Movimientos:** los últimos 20, con la cantidad con signo (una salida resta).
- `inventory.csv.ts`: función pura que arma el CSV.
  - Formato: BOM, `;` y CRLF.
  - Comillas para los valores con `;`, comillas, saltos de línea o espacios en los extremos.
  - Apóstrofo ante `= + - @`, tabulación o retorno de carro.
  - El nombre del archivo se calcula con la fecha de Chile, usando `calendarDateIn` de `demo/zoned-time.ts`.
- Mensajes de validación en español, con concordancia neutra ("… no puede pasar de 1.000.000.").
- Swagger: los 7 endpoints, con el CSV como `text/csv`.

**Verificación**
- **Backend:** lint, typecheck, build y `npm audit --omit=dev` (0 vulnerabilidades) limpios. En total, **242 pruebas**:
  - 19 unitarias nuevas en `inventory-rules.test.ts`: CSV, cuerpos y parámetros;
  - 17 de integración en `inventory.test.ts`, criterios 1–7, entre ellas cinco reposiciones simultáneas que suman todas, correcciones simultáneas con la suma de movimientos igual al stock, un producto sin fila de inventario, acceso a otra tienda en cada endpoint, 401 y 403;
  - la prueba de Swagger, ampliada con las 7 rutas.
- **Frontend:** suite E2E completa **68/68** (sin cambios en el frontend). Una primera corrida tuvo un timeout puntual de 5 s en el registro de la landing, por la carga del equipo; pasó al repetirla sola y en la corrida completa siguiente.
- **En vivo** contra la API de desarrollo, con la demo "Panadería Doña Rosa":
  - **Lista:** primero Sopaipillas (agotado), luego Torta de chocolate (3/5, stock bajo); contadores `total 6 · en stock 5 · normal 4 · bajo 1 · agotado 1`. La campana marca 2.
  - **Cambios de stock:** reponer 5 y corregir de vuelta a 3, ambos con su movimiento. Corregir al mismo valor responde 422 "Ya tienes 3 unidades registradas.".
  - **CSV:** BOM `efbbbf`, nombre `inventario-2026-12-18.csv`.
  - **Swagger UI:** sin errores ni warnings en la consola.
