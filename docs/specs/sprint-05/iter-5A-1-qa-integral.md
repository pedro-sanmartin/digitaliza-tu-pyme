# Sprint 05 · Iteración 5A-1 — QA integral del MVP
**Estado:** ✅ Spec aprobada (2026-12-21, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #50 · **Rama:** `pedro/5a-1-qa-integral`, creada desde `main` después del merge de 4D-1 (PR #49) · Mergeada en `main` (PR #51)
**Referencias:** metas de calidad técnica del entregable (`docs/PLAN_SPRINTS.md`, tabla de KPIs) · `.cursorrules` §5 (seguridad) y §4 (accesibilidad) · `docs/STACK_TECNOLOGICO.md` (pruebas) · RB-01 a RB-08
**Criterio de trabajo (Pedro, 2026-12-21):** todo automatizado y basta con una demo funcional.
---

## Objetivo
Comprobar, con pruebas que se pueden repetir, que el MVP cumple las metas de calidad del entregable y dejar el resultado en **`docs/QA_MVP.md`**. Las metas son:
- cada usuario ve solo lo suyo;
- seguridad, accesibilidad y rendimiento.

Lo que falle y se arregle en pocas líneas se corrige aquí; lo demás queda anotado en el informe.

## Historias de usuario (por rol)
- **Como emprendedor/a**, quiero que nadie más pueda ver ni cambiar mi tienda, mis pedidos ni mis datos.
- **Como equipo de la plataforma**, quiero saber, con números medidos, si el MVP está listo para el piloto de 20 tiendas.

## Alcance
1. **Acceso cruzado (backend, integración):** una prueba que recorre **todas las rutas** del documento OpenAPI con tres actores:
   - tienda A;
   - tienda B;
   - soporte (`admin_plataforma`).

   Comprueba que:
   - sin sesión, toda ruta privada responde 401;
   - con el rol equivocado responde 403;
   - con los ids de la otra tienda responde 404 y no hay cambios en la BD;
   - ninguna respuesta trae datos de la otra tienda.

   Si aparece una ruta nueva sin clasificar, la prueba falla, así que no queda ninguna sin revisar.
2. **Seguridad (backend, integración + revisión):**
   - cabeceras de Helmet y CORS solo para el origen de la app;
   - la cookie de refresh `HttpOnly`, `SameSite` y `Secure` en producción;
   - el límite de intentos del login;
   - los errores 500 sin detalles internos;
   - cuerpos demasiado grandes rechazados;
   - en el repositorio no hay secretos (tokens, claves privadas, `.env`). Una prueba busca patrones conocidos en los archivos versionados.
   - `npm audit --omit=dev` en los dos lados.
3. **Accesibilidad (E2E):**
   - axe a 390 px en **todas** las pantallas: pública, de la tienda, del admin y diálogos principales;
   - un recorrido solo con teclado por el flujo principal: entrar, crear un producto y cambiar el estado de un pedido.
4. **Rendimiento:**
   - **Lighthouse móvil** sobre el build de producción en la landing, el login y la vitrina demo. Metas: rendimiento > 90 y accesibilidad > 95.
   - **Bundle inicial:** el JavaScript y el CSS que carga la primera pantalla, gzip, < 200 KB. Un script lo mide después del build.
   - **Cobertura:** Vitest con `@vitest/coverage-v8` (el proveedor oficial de Vitest), con la meta ≥ 70 % en el backend y ≥ 75 % en el frontend. Si no se llega, se agregan pruebas donde falten.
   - **Carga "20× piloto" (decisión 1):**
     - un script propio en Node (`fetch`, sin dependencias nuevas) simula 20 tiendas usando la app a la vez contra la API local de producción: login, Inicio, productos, inventario, pedidos, reportes y vitrina pública con un pedido;
     - mide el promedio y el p95 por endpoint. Meta: un promedio < 500 ms y ningún error 5xx.
5. **`docs/QA_MVP.md`:**
   - cada meta con su valor medido, su estado (✅, ⚠️ o ❌), cómo se reproduce y lo que se corrigió;
   - lo que solo se puede medir publicado (la carga en una red 4G real, la disponibilidad o Sentry) queda como "se mide en 5B-1".

## Fuera de alcance
- Pentest externo y pruebas en dispositivos físicos.
- Cambios de diseño o funcionalidades nuevas.
- Medir en producción: eso es 5B-1.

## Criterios de aceptación
1. La prueba de acceso cruzado cubre el 100 % de las rutas del OpenAPI y está en verde.
2. Las pruebas de seguridad están en verde, no hay secretos versionados y `npm audit` está limpio.
3. axe sin violaciones a 390 px en todas las pantallas y el recorrido con teclado completo.
4. Lighthouse, bundle, cobertura y carga medidos y dentro de la meta, o con la diferencia explicada en el informe.
5. **`docs/QA_MVP.md`** completo y enlazado desde el README.
6. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y audit limpios;
   - E2E en verde con la consola limpia;
   - verificación en vivo sin errores ni warnings;
   - CI en verde.

## Plan de pruebas
- **Integración (backend):** `access-matrix.test.ts` (acceso cruzado) y `security.test.ts` (cabeceras, cookie, límite, 500, tamaño del cuerpo, secretos).
- **E2E:** `qa.spec.ts`, con axe en todas las pantallas a 390 px y el recorrido con teclado.
- **Scripts de medición:**
  - `npm run lighthouse` (amplía las páginas);
  - `npm run bundle:size` (frontend);
  - `npm run coverage` (en los dos lados);
  - `npm run load:pilot` (backend).

## Decisiones tomadas al aprobar
1. **Carga:** un script propio en Node, sin dependencias nuevas.
2. **Cobertura:** si no se llega a la meta, se agregan pruebas donde falten.
3. **Lighthouse:** si queda bajo 90, se corrige lo simple y el resto se documenta.

## Resultado
Implementada el 2026-12-21. El detalle de cada medición está en **`docs/QA_MVP.md`**, enlazado desde el README.

1. **Acceso cruzado:**
   - `access-matrix.test.ts` clasifica y prueba las 57 rutas del OpenAPI (102 casos): 401, 403, 404 con la BD sin cambios, y sin datos de la otra tienda;
   - no hubo fugas.
2. **Seguridad:**
   - `security.test.ts` (9 casos): JWT manipulados, asignación masiva, inyección y secretos versionados;
   - cabeceras, CORS, cookie, límites, 413 y 500 ya estaban probados en `app.test.ts` y `auth.test.ts`;
   - se corrigió un aviso alto nuevo de `mysql2` (vía Prisma) con `overrides`; el audit de producción da 0 en los dos lados.
3. **Accesibilidad:** `qa.spec.ts` pasa axe a 390 px en 17 pantallas y 4 diálogos, sin violaciones. El recorrido solo con teclado (entrar, crear un producto y aceptar un pedido) se completa.
4. **Rendimiento:**
   - Lighthouse móvil: rendimiento 96–100 y accesibilidad 96–100 en la landing, el login y la vitrina;
   - bundle inicial de 86,5 KB gzip;
   - cobertura de 95,7 % en el backend y 76,5 % en el frontend (partía en 67,4 %; se agregaron pruebas, decisión 2);
   - carga con 20 tiendas: 10–52 ms de promedio por endpoint y 0 errores 5xx;
   - ⚠️ el login con 20 entradas en el mismo instante promedia 1,15 s, por bcrypt de 12 rondas (el mínimo de seguridad); un login solo tarda 210 ms. No se bajan las rondas; queda explicado en el informe.
5. **Scripts nuevos:**
   - `npm run coverage` en los dos lados;
   - `npm run bundle:size` (frontend);
   - `npm run load:pilot` (backend);
   - `npm run lighthouse` mide también el login y la vitrina con su propia API, y `vite preview` usa el mismo proxy `/api`.
6. **Calidad:**
   - lint, typecheck, pruebas (516 en el backend y 454 en el frontend), build y audit limpios;
   - 142 de 142 E2E con la consola limpia.
   - Observado y documentado: un 500 intermitente del proxy de Vite en los E2E (1 de 5 corridas, no reproducido después).
   - Lo que necesita la app publicada queda para 5B-1.
