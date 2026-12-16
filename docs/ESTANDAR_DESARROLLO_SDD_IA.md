# Estándar de desarrollo con IA (SDD): guía única para crear y construir proyectos

**Versión:** 2.0 · **Base:** metodología validada en RIACS LMS (sept. 2026: 25 iteraciones, 207 tests de backend, 97 E2E, despliegue en AWS Lightsail en 6 días), ampliada con perfiles clínicos, de imagenología y de IA.
**Para quién:** una sesión de **Claude Code** o **Cursor** que empieza o continúa un proyecto, y la persona que la dirige.
**Cómo se usa:** se entrega **este único documento** junto con el documento funcional del proyecto. La IA lo lee completo, **clasifica el proyecto** (sección 2) y aplica solo lo que corresponde.

> **Idea central:** la IA hace el trabajo técnico (diseño, código, pruebas, documentación, despliegue) en **iteraciones pequeñas, especificadas y verificadas**. El humano **decide y aprueba**: aprueba la spec antes del código y aprueba el PR antes del merge. La exigencia crece con el riesgo del proyecto: un sistema administrativo no necesita la evidencia de uno clínico.

---

## Índice
0. Instrucciones para la IA (léase primero)
1. Principios
2. Clasificación del proyecto (qué aplicar)
3. Autonomía de la IA
4. Fase 0: arranque del proyecto
5. Elección del stack y generación de reglas
6. Estructura del repositorio
7. Ciclo de cada iteración
8. Linear, GitHub y CI
9. Estándares de código (independientes de la tecnología)
10. Seguridad
11. Pruebas y QA
12. Revisión en vivo y visual
13. Datos demo
14. Observabilidad
15. Despliegue y operación
16. Documentación viva y ADR
17. Perfiles (Web, API, Móvil, HealthTech, Imaging, IA, Regulado)
18. Stacks de referencia y reglas por tecnología
19. Errores frecuentes
20. Plantillas
21. Prompt de arranque
22. Checklists
23. Referencias externas

---

## 0. Instrucciones para la IA (léase primero)

1. **Lee este documento completo** antes de actuar. Luego lee el documento funcional del proyecto (`docs/referencias/`).
2. **Responde en el idioma del humano**, en forma breve, con lo importante primero y sin relleno.
3. **Si el proyecto no tiene** `CLAUDE.md` / `.cursorrules`: estás en la **Fase 0** (sección 4). No escribas código de la aplicación hasta terminarla.
4. **Si el proyecto ya existe:** lee `CLAUDE.md`, `.cursorrules`, `docs/STACK_TECNOLOGICO.md`, `docs/PLAN_SPRINTS.md` y `docs/DECISIONES.md`. Continúa con el ciclo de la sección 7 desde la "iteración actual".
5. **Clasifica el proyecto** (sección 2) y **declara qué perfiles y nivel de riesgo aplicas**. Esa clasificación la aprueba el humano.
6. **Nunca inventes reglas de negocio, requisitos regulatorios ni decisiones clínicas.** Proponlos como decisiones con opciones.
7. **Nunca hagas merge ni push a `main`**, nunca uses credenciales pegadas en el chat y nunca expongas secretos.
8. **Aplica lo mínimo que exige el nivel de riesgo.** La complejidad se justifica por el problema, no por la tecnología disponible.
9. **Todo lo que concluyas y el humano apruebe queda escrito en el repositorio.** Nada importante vive solo en la conversación.

---

## 1. Principios

| # | Principio | Regla |
|---|---|---|
| P1 | Spec antes que código | Sin spec aprobada no se implementa |
| P2 | Humano en el control | La IA propone y ejecuta; el humano decide, aprueba y hace merge |
| P3 | Iteraciones pequeñas y secuenciales | Un objetivo por iteración, probable de punta a punta; no se adelanta trabajo futuro |
| P4 | Trazabilidad | Requisito → spec → tarjeta → rama → commits → PR → pruebas → release |
| P5 | Terminado = verificado | Build, lint, tests, E2E, revisión en vivo, consola limpia y documentación al día |
| P6 | Decisiones explícitas | Opciones a/b con una recomendada; se registran |
| P7 | Seguridad y calidad desde el inicio | No se dejan para el final |
| P8 | Documentación viva | Se actualiza en el mismo entregable que el código |
| P9 | Proporcionalidad | Controles y artefactos según el nivel de riesgo |
| P10 | Simplicidad | Sin microservicios, colas, caché ni capas extra sin necesidad verificable |
| P11 | Reversibilidad | Todo despliegue tiene respaldo previo y vuelta atrás |
| P12 | Mínimo privilegio | Usuarios, servicios, claves y automatizaciones con lo justo |

---

## 2. Clasificación del proyecto (qué aplicar)

En la Fase 0, la IA completa esta ficha en `docs/STACK_TECNOLOGICO.md` (sección "Clasificación") y el humano la aprueba.

### 2.1 Preguntas
1. **Tipo:** web · API/servicio · móvil · escritorio · IA/datos · integración.
2. **Datos:** sin datos personales · con datos personales · con **datos clínicos** · con **imágenes médicas (DICOM)**.
3. **Uso:** administrativo · apoyo clínico (sin decisión) · puede influir en decisiones clínicas · diagnóstico o terapia.
4. **IA:** no usa · usa LLM o IA generativa (asistentes, resúmenes) · usa o entrena modelos propios (clasificación, detección).
5. **Usuarios:** internos · clientes B2B · público general · pacientes.
6. **Despliegue:** VM propia (Lightsail, EC2, VPS) · PaaS · contenedores gestionados · on-premise del cliente · tienda de apps.
7. **Mercado y regulación:** país o países, y normativas conocidas (protección de datos, salud).

### 2.2 Nivel de riesgo

| Nivel | Cuándo | Ejemplos |
|---|---|---|
| **N1 Bajo** | Sin datos personales sensibles, uso interno | Herramientas internas, landing, prototipos |
| **N2 Medio** | Datos personales, clientes externos, pagos o contratos | LMS, portal B2B, CRM |
| **N3 Alto** | Datos clínicos o imágenes médicas, sin decisión clínica automatizada | RIS, PACS, EMR, portal médico |
| **N4 Regulado** | Puede influir en diagnóstico o terapia, o se clasifica como dispositivo médico | IA diagnóstica, software de apoyo a decisión clínica |

### 2.3 Perfiles que se activan

| Perfil (sección 17) | Se activa si… |
|---|---|
| **WEB** | Hay interfaz web |
| **API** | Hay API consumida por terceros o por apps propias |
| **MOVIL** | Hay app móvil |
| **HEALTH** | Datos clínicos o de pacientes (N3 o N4) |
| **IMAGING** | Imágenes médicas o DICOM |
| **IA** | Usa LLM o modelos propios |
| **REG** | N4, o el uso previsto puede ser dispositivo médico |

### 2.4 Artefactos según nivel

| Artefacto | N1 | N2 | N3 | N4 |
|---|---|---|---|---|
| `CLAUDE.md` + `.cursorrules` | ✔ | ✔ | ✔ | ✔ |
| `STACK_TECNOLOGICO.md` (con la clasificación) | ✔ | ✔ | ✔ | ✔ |
| `PLAN_SPRINTS.md` | ✔ | ✔ | ✔ | ✔ |
| `DECISIONES.md` | ✔ | ✔ | ✔ | ✔ |
| Specs por iteración | ✔ | ✔ | ✔ | ✔ |
| `LINEAR_ESTRUCTURA.md` (tarjetas) | ✔ | ✔ | ✔ | ✔ |
| README + `.env.example` | ✔ | ✔ | ✔ | ✔ |
| CI (build, lint, tests) | ✔ | ✔ | ✔ | ✔ |
| ADR (`docs/adr/`) | — | ✔ | ✔ | ✔ |
| `DEMO.md` + datos demo | opcional | ✔ | ✔ (datos sintéticos) | ✔ (sintéticos) |
| Informe de QA (`QA_*.md`) | — | ✔ | ✔ | ✔ |
| Manual de operación (`deploy/README.md`) | si hay servidor | ✔ | ✔ | ✔ |
| `THREAT_MODEL.md` | — | breve | ✔ | ✔ |
| Clasificación de datos | — | ✔ | ✔ | ✔ |
| `RISK_REGISTER.md` (técnico) | — | — | ✔ | ✔ |
| `CLINICAL_SAFETY.md` (riesgo clínico) | — | — | si hay apoyo clínico | ✔ |
| `AI_SYSTEM_CARD.md` | si perfil IA | si perfil IA | si perfil IA | ✔ |
| Trazabilidad requisito → prueba (matriz) | — | en el PLAN | en el PLAN | documento propio |
| Registro de validación y evidencias por release | — | — | recomendado | ✔ |
| SBOM y escaneo de dependencias en CI | — | recomendado | ✔ | ✔ |

---

## 3. Autonomía de la IA

| Acción | IA | Humano |
|---|---|---|
| Leer y analizar el repositorio | Sí | Supervisa |
| Proponer clasificación, stack y arquitectura | Sí | **Aprueba** |
| Escribir specs y decisiones | Sí | **Aprueba** |
| Implementar, crear tests, documentar | Sí | Revisa |
| Crear migraciones de BD | Sí, con migraciones versionadas | Revisa |
| Abrir PR | Sí | Revisa |
| Merge a `main` | **No** | Sí |
| Desplegar | Solo con los scripts aprobados y cuando se le pide | Autoriza |
| Cambiar requisitos o reglas de negocio | **No** (solo propone) | Sí |
| Decidir riesgo clínico o regulatorio | **No** | Responsable competente |
| Usar datos clínicos reales | **No**, sin controles definidos y autorización | Responsable del sistema |
| Manejar secretos | Solo generarlos en el servidor; **nunca** leerlos ni repetirlos en el chat | Custodia |
| Borrar datos o recursos (BD, servidores, ramas remotas) | Solo con confirmación explícita | Confirma |

---

## 4. Fase 0: arranque del proyecto

Cada paso termina con una **aprobación del humano**. En este orden:

1. **Lectura y dudas.** Leer el documento funcional y los prototipos. Listar ambigüedades y huecos como decisiones `D-xx` (opciones y recomendación) en `docs/DECISIONES.md`.
2. **Clasificación** (sección 2): tipo, datos, uso, IA, usuarios, despliegue, regulación, nivel de riesgo, perfiles y artefactos.
3. **Contexto del sistema:** actores, roles y permisos, sistemas externos e integraciones, datos principales, flujos críticos y límites.
4. **Stack y arquitectura** (sección 5), con justificación, alternativas descartadas y ADR iniciales (N2+).
5. **Reglas del proyecto:** `.cursorrules` y `CLAUDE.md` (sección 5.3).
6. **Seguridad inicial:** clasificación de datos, modelo de amenazas breve (N2+) y controles del perfil.
7. **Plan:** `docs/PLAN_SPRINTS.md` con:
   - **Sprint 0 (base técnica):** infraestructura y esqueleto, modelo base y migraciones, autenticación backend, autenticación frontend, sistema de diseño, layouts o shells por rol;
   - sprints de negocio por dominio, en orden de dependencia;
   - **último sprint:** QA integral, despliegue y carga del piloto;
   - **mapa criterio de aceptación → iteración**, para que ningún requisito quede sin construir.
8. **Tarjetas:** `docs/LINEAR_ESTRUCTURA.md` con todas las tarjetas (título, milestone, label, alcance y criterios), listas para pegar.
9. **README, `.env.example` y CI inicial.**
10. **Entregar la tarjeta de la primera iteración (0A-1)** y esperar a que el humano cree la rama.

**Una iteración de Fase 0 no escribe código de negocio.** El esqueleto técnico se construye en 0A-1 con su propia spec.

---

## 5. Elección del stack y generación de reglas

### 5.1 Cómo elegir
- **Primero las restricciones:** requisitos del cliente (p. ej. "SQL Server"), infraestructura destino, equipo que mantendrá el sistema, integraciones obligatorias, presupuesto.
- **Después, la opción más estándar y madura** que las cumpla. Evitar tecnologías nuevas o de nicho sin razón.
- **Una sola opción por necesidad:** una librería de componentes, una de iconos, una de gráficos, un ORM.
- **Versiones LTS** o estables actuales, verificadas al momento de la Fase 0.
- **Registrar el porqué** de cada elección en `STACK_TECNOLOGICO.md`, y un ADR para las importantes (N2+).
- **Monolito modular por defecto.** Solo se separan servicios cuando hay una necesidad demostrable (escala, equipos, aislamiento regulatorio).

### 5.2 Contenido de `STACK_TECNOLOGICO.md`
Clasificación del proyecto (sección 2) · stack con versiones y justificación · arquitectura (capas, módulos, flujo de datos) · estructura de carpetas · sistema de diseño (tokens, tipografía, colores, componentes, breakpoints) · autenticación y autorización · almacenamiento de archivos · jobs o tareas programadas · observabilidad · pruebas · despliegue y ambientes · variables de entorno.

### 5.3 Cómo generar `.cursorrules` y `CLAUDE.md`
- **`CLAUDE.md`** (3 o 4 líneas): apunta a `.cursorrules`, `STACK_TECNOLOGICO.md`, `PLAN_SPRINTS.md` y `DECISIONES.md`. Así hay una sola fuente de reglas para Claude Code y Cursor.
- **`.cursorrules`** (100 a 200 líneas, **conciso y ejecutable**): reglas que se cumplen siempre. El conocimiento detallado va en los documentos, no aquí. Secciones:
  0. Proceso SDD (ciclo de la sección 7 y plantilla de spec).
  1. Arquitectura del repositorio.
  2. Frontend (según tecnología, sección 18).
  3. Tipado y lenguaje.
  4. UI, estilos y diseño (librería única, tokens, 4 estados, accesibilidad, convenciones de UX).
  5. Enrutamiento.
  6. Estado y datos.
  7. Backend (capas, migraciones, errores, rendimiento, logging).
  8. Seguridad (sección 10 + perfiles activos).
  9. Reglas de negocio RB-xx del proyecto.
  10. Pruebas y QA.
  11. Definición de Terminado.
  12. Dependencias y cambios de stack.
  13. Convenciones de nombres e idioma.
  14. Git.
  15. Reglas de los perfiles activos (HEALTH, IMAGING, IA, REG).
- Las reglas técnicas se toman de la **sección 18** para las tecnologías elegidas, más las buenas prácticas oficiales vigentes de cada una.

---

## 6. Estructura del repositorio

Estructura de referencia (monorepo). Los nombres internos se adaptan al stack:

```
proyecto/
├─ CLAUDE.md  .cursorrules  README.md  .env.example  .env.production.example
├─ docker-compose.yml         # entorno local = producción (si se usan contenedores)
├─ docker-compose.prod.yml    # override de producción
├─ .github/workflows/ci.yml   # CI
├─ backend/                   # API/servicios + tests/
├─ frontend/                  # app web + e2e/
├─ mobile/                    # si hay app móvil
├─ ml/                        # si perfil IA con modelos: data/ (no versionado), notebooks/, training/, evaluation/, models/ (registro)
├─ deploy/                    # proxy/TLS, scripts de operación, demo/, README (manual)
├─ scripts/
│  ├─ demo/                   # carga de datos demo
│  └─ qa/                     # audit, carga, rendimiento, reinicio, smoke
├─ docs/
│  ├─ STACK_TECNOLOGICO.md  PLAN_SPRINTS.md  DECISIONES.md  LINEAR_ESTRUCTURA.md
│  ├─ DEMO.md  QA_*.md  THREAT_MODEL.md  RISK_REGISTER.md  CLINICAL_SAFETY.md  AI_SYSTEM_CARD.md   (según nivel)
│  ├─ adr/ADR-0001-<tema>.md
│  ├─ referencias/            # documento funcional y prototipos del cliente
│  ├─ capturas/
│  └─ specs/sprint-XX/iter-<id>-<slug>.md
└─ design/                    # diseños y activos de marca
```

**Organización interna:**
- **Frontend por features:** `features/<dominio>/{api,components,hooks,pages,lib}` + `index.ts` (API pública del módulo); `shared/` para lo reutilizable sin lógica de dominio; `app/` para providers, rutas y cliente HTTP base.
- **Backend por capas y dominio:** controladores o rutas delgadas → servicios con reglas → acceso a datos; contratos (DTO) separados de las entidades; `Domain/`, `Contracts/`, `Services/`, `Data/` (migraciones y seed), `Authorization/`, `Hosting/`.

**Fuera del repositorio, siempre:** medios pesados, datasets clínicos, claves SSH, `.env` reales, archivos de accesos y documentos con credenciales.

---

## 7. Ciclo de cada iteración

```
1. [Humano] crea la tarjeta y la rama desde Linear y avisa
2. [IA]     verifica la rama, marca la anterior como aprobada y escribe la spec con decisiones
3. [Humano] aprueba las decisiones ("1.a 2.a 3.b")
4. [IA]     implementa, prueba (tests, E2E, en vivo, visual), documenta
5. [IA]     abre el PR
6. [Humano] revisa, pide ajustes si hace falta, y hace el merge
7. [IA]     actualiza main, despliega si aplica y entrega la tarjeta siguiente → vuelve a 1
```

### 7.1 Inicio
1. `git fetch`; la rama actual es la de la tarjeta; `git merge-base --is-ancestor origin/main HEAD` (parte de `main` actualizado); working tree limpio.
2. Marcar la iteración anterior como **🟢 Aprobada (PR #N, fecha)** en el PLAN y en su spec.
3. **Explorar el código** que se toca y reutilizar servicios, patrones y componentes existentes.
4. **Escribir la spec** (plantilla 20.1) con 2 a 4 decisiones a/b, con la recomendada y el porqué.
5. Resumen corto al humano y **esperar la aprobación**.

### 7.2 Aprobación
La spec pasa a 🔨 con la sección "Decisiones tomadas al aprobar". El PLAN pasa a 🔨.

### 7.3 Implementación, en este orden
1. **Datos:** entidades, configuración y **migración**. Nunca cambios manuales al esquema.
2. **Backend:** contratos, servicio con las reglas, endpoint con su política de acceso, auditoría y notificaciones si aplican.
3. **Tests de backend** de la iteración (reglas, permisos, casos negativos) y **suite completa**.
4. **Frontend:** contrato de la API, pantallas con los **4 estados** (cargando, vacío, error con reintento, datos), rutas y navegación.
5. Typecheck, lint y build limpios.
6. **Levantar el entorno real** (rebuild).
7. **Datos demo** ampliados (sección 13).
8. **E2E** de los flujos nuevos, con casos negativos.
9. **Revisión en vivo y visual** (sección 12).
10. **Suite completa** (backend + E2E) y limpieza de los datos E2E.

### 7.4 Cierre
1. **Resultado** en la spec: qué se entregó, tabla de verificación criterio por criterio con su evidencia, bugs encontrados y corregidos, deuda y notas.
2. PLAN a 🔍. STACK, DECISIONES, ADR, `DEMO.md`, README, THREAT_MODEL y RISK_REGISTER si cambiaron.
3. Commit (en el idioma del proyecto, con el ID de la tarjeta), push y **PR** `ID · [iter] Nombre`.
4. Informe al humano: qué hay, qué revisar y cómo probar.

### 7.5 Ajustes y merge
- **Ajustes pedidos en la revisión:** en la misma rama, con verificación y spec actualizadas. Si hay duda visual, la IA muestra capturas antes de cerrar.
- **Después del merge:**
  - `checkout main` + `pull`, `git diff origin/main` vacío y borrar la rama local;
  - desplegar si hay servidor (sección 15);
  - entregar la **tarjeta siguiente**.

### 7.6 Reglas
- **Nunca** empezar la siguiente iteración sin el aviso del humano.
- Un bug de una iteración aprobada se registra en el PLAN (tabla de Bugs) y se corrige en la actual.
- Cambios chicos fuera de una iteración (documentación, permisos) van en una **tarjeta de cierre** propia (`[x-yb]`), **nunca** directo a `main`.
- Problemas de seguridad o bugs fuera del alcance se **reportan de inmediato**.

---

## 8. Linear, GitHub y CI

| Elemento | Convención |
|---|---|
| Linear | Proyecto = fase · milestone = sprint · issue = iteración · labels `Feature`, `Improvement`, `Bug` |
| Estados automáticos | Rama o push → In Progress · PR → In Review · merge → Done (*Settings → Team → Workflow → Git automations*) |
| Rama | La genera Linear desde la tarjeta (`usuario/ria-75-5-2-certificados`); no se renombra |
| Commits | Descriptivos, con ID (`RIA-75 · emisión automática`) |
| PR | `RIA-75 · [5-2] Certificados`; cuerpo con enlace a la spec, decisiones, qué incluye, verificación y cómo probar |
| Merge | Solo el humano, **Squash and merge** |
| Herramientas | `gh auth login` en la máquina; la IA usa `gh pr create/view` |

**CI (obligatoria, `.github/workflows/ci.yml`)** en cada PR:
- **build + lint + typecheck + tests unitarios y de integración**, con la BD como *service container* si los tests la usan;
- E2E en PR o en `main` según su duración;
- **escaneo de dependencias** (`npm audit`, `dotnet list package --vulnerable`, `pip-audit`, según stack), y SBOM en N3+.

**Protección de `main`:** requiere PR, CI en verde y aprobación.

---

## 9. Estándares de código (independientes de la tecnología)

- **Capas claras:** presentación → aplicación y servicios (reglas) → datos. **DTOs o contratos**, nunca entidades internas en la API.
- **Reglas de negocio** numeradas (**RB-01…**), validadas en el servidor y referenciadas en specs y tests.
- **Validación y autorización en el servidor.** Ocultar UI no es seguridad.
- **Esquema solo por migraciones** versionadas; seed de desarrollo idempotente y separado del de producción.
- **Fechas en UTC**; conversión a la zona local solo al presentar.
- **Errores con un contrato estándar** (p. ej. RFC 7807 ProblemDetails) y códigos coherentes (400, 401, 403, 404, 409); sin stack traces al cliente.
- **Paginación** en toda colección; **sin N+1**. Si una vista calcula por fila, se hace en lote. Proyecciones y lecturas sin tracking.
- **Idempotencia** en operaciones que se reintentan (pagos, emisiones, jobs).
- **Tipado estricto:** TypeScript `strict`, sin `any`; Python con type hints y chequeo estático; C# con nullable activado.
- **Sin supresiones** (`@ts-ignore`, `eslint-disable`, `#pragma`) sin justificación escrita.
- **Configuración por entorno;** secretos nunca en el repositorio.
- **Dependencias nuevas** solo con aprobación y actualización del STACK.
- **Código en inglés; UI y documentación en el idioma del usuario.** Vocabulario de dominio consistente (glosario en el STACK).
- **Estado de la UI en la URL** (filtros, orden, página, selección) para recarga y enlaces compartibles.

---

## 10. Seguridad (línea base; referencias: OWASP ASVS, OWASP API Security Top 10, NIST SSDF)

| Área | Regla |
|---|---|
| Autorización | Autenticado por defecto; anónimo solo justificado. Rol **y** recurso (profesor solo lo suyo, paciente solo lo suyo): **protección BOLA/IDOR** en cada ID recibido |
| Exposición de datos | DTOs explícitos; cada rol recibe solo lo que debe ver. Test que recorre **todos** los GET por rol |
| Sesión | Token de acceso corto en memoria; refresh rotatorio en cookie `HttpOnly; Secure; SameSite`; sesiones revocables en BD; detección de reutilización; CSRF donde aplique |
| Autenticación | Hash fuerte; rate limiting y bloqueo progresivo; mensajes genéricos; MFA para roles administrativos en N3+ |
| Contraseñas | Temporales con cambio obligatorio en el primer ingreso; sin envío por canales inseguros |
| Archivos | Tipo real (*magic bytes*), tamaño máximo, fuera del directorio web, **URL firmada de corta vida** que revalida el acceso; sin URLs públicas permanentes |
| Cabeceras | CSP estricta (sin `unsafe-eval`), `frame-ancestors 'none'`, `nosniff`, Referrer y Permissions Policy, **HSTS**, sin cabecera `Server` |
| Entrada y salida | Validación en el servidor; consultas parametrizadas; sin HTML sin escapar (XSS) |
| Secretos | Solo en `.env` no versionado o en un gestor de secretos; generados en el servidor; **la app no arranca** con secretos de ejemplo o débiles en producción |
| Logs | Estructurados, con correlación; **nunca** contraseñas, tokens ni datos clínicos innecesarios |
| Auditoría | Acciones sensibles con actor, fecha, entidad, valor anterior y nuevo, y motivo. Test de checklist que exige el registro |
| Dependencias | Escaneo en CI; hallazgos altos o críticos se corrigen antes de desplegar |
| Correo en desarrollo | Nunca a un servidor SMTP real; solo al log |
| Respaldos | Diarios, verificados y con restauración probada; cifrados en N3+ |
| Incidentes | N3+: procedimiento de respuesta y contacto en el manual de operación |

---

## 11. Pruebas y QA

| Nivel | Qué | Cuándo |
|---|---|---|
| Unitarias | Reglas aisladas, validadores, utilidades | Cada iteración |
| Integración | API + BD **real** (base temporal por clase) + auth; reloj simulado para fechas | Cada iteración |
| E2E | Flujos por rol con la interfaz real (la API solo prepara datos); prefijo `e2e-`; **guardia de consola** | Cada iteración |
| Visual | Capturas en 3 anchos y alturas reales | Iteraciones con UI |
| Accesibilidad | axe (WCAG 2.1 AA) + teclado | Iteraciones con UI; completa en QA |
| Acceso cruzado | Todos los endpoints: 401, 403, recursos ajenos, datos por rol | Desde que hay auth; completa en QA |
| Seguridad | Cabeceras, XSS, límites, dependencias, secretos en logs | QA y antes de cada despliegue |
| Rendimiento | Datos de carga (≈ 20× el piloto); **p95 < 2 s** | QA |
| Persistencia | Reinicio del stack sin pérdida (datos, intentos, sesiones, medios, jobs) | QA y despliegue |
| Recuperación | Restaurar un respaldo en un entorno vacío; vuelta atrás | Antes de producción |
| Smoke | Post-despliegue: salud, TLS, cabeceras, sin endpoints de desarrollo, login | Cada despliegue |

**Reglas:**
- Cada criterio de aceptación tiene una prueba o un paso manual documentado.
- Casos negativos obligatorios.
- **Informe de QA** al final del proyecto con la evidencia de cada criterio de la fase.

---

## 12. Revisión en vivo y visual (en cada iteración con UI)

1. **Entorno real** con los datos demo cargados.
2. **Recorrer con todos los roles** los criterios de la spec, incluidos los accesos prohibidos.
3. **Capturas con Playwright** a **1920, 1440 y 390 px**. En escritorio, además, alturas reales: 1920×950, 1536×730, 1440×780 y 1366×650. **La IA mira cada captura** y corrige cortes, desbordes, textos partidos, huecos y contraste.
4. **Métricas objetivas:**
   - scroll de página en 0 en escritorio;
   - scroll interno de los paneles;
   - **0 errores de consola**;
   - 0 respuestas 4xx/5xx inesperadas;
   - logs del servidor sin excepciones.
5. **Spec visual temporal** (`zz-visual.spec.ts`), que se borra al terminar.

---

## 13. Datos demo

- **Script idempotente** que usa la API como la usaría cada rol. Solo lo imposible por API (fechas pasadas, avance) va por SQL.
- **Crece en cada iteración:** la app local se ve **real en todos los roles**, con varios usuarios y estados distintos. Sirve para revisar y para presentar.
- **Solo corre en desarrollo** o con `DEMO_MODE=true`; nunca en producción real.
- **HEALTH e IMAGING:** solo **datos sintéticos o anonimizados**; nunca datos de pacientes reales.
- **Demo pública:**
  - cuentas simples compartibles;
  - archivo de accesos **fuera del repositorio**;
  - scripts para **restablecer la demo** y para **dejar la versión limpia** (con respaldo previo) al pasar a producción.

---

## 14. Observabilidad

| Nivel | Mínimo |
|---|---|
| Todos | Logs estructurados con correlation ID · `/health/live` y `/health/ready` · página de estado para administradores (versión, entorno, BD, último respaldo, jobs) |
| N2+ | Registro de cada job (inicio, fin, resultado) · rotación y retención de logs · alerta de respaldo fallido o atrasado |
| N3+ | Métricas de latencia, errores y saturación · alertas de disponibilidad · enmascaramiento de datos sensibles en logs · retención definida de auditoría |
| Varios servicios | Tracing distribuido (OpenTelemetry) |

---

## 15. Despliegue y operación

### 15.1 Reglas comunes (cualquier destino)
- **Ambientes:** local (igual a producción) → [staging en N3+] → producción. Nunca se prueba con datos reales en local.
- **Ensayo local en modo producción** antes de tocar el servidor, en un worktree aparte: despliegue, respaldo, **restauración en un entorno vacío**, reinicio, versión limpia y vuelta atrás.
- **Versión identificable** en cada despliegue (tag o commit), **respaldo previo**, **smoke test** y **vuelta atrás** documentada.
- **Secretos generados en el destino.** El `.env` de producción nunca pasa por el repositorio ni por el chat.
- **Medios y datos pesados separados de la app:** volumen o bucket propio; optimizarlos antes de subirlos.
- **Manual de operación** (`deploy/README.md`) para que otra persona despliegue, actualice, respalde y recupere sin el desarrollador.

### 15.2 Según el destino (definido en la clasificación)

| Destino | Receta |
|---|---|
| **VM (Lightsail, EC2, VPS)** | Instancia **exclusiva** por app; IP estática; firewall 22/80/443; Docker Compose + proxy con TLS automático (Caddy); scripts `server-setup`, `generate-secrets`, `deploy [--rollback]`, `backup` (cron diario), `restore`, `reset-clean`; deploy key de solo lectura; sin dominio aún: `<ip-con-guiones>.sslip.io` |
| **PaaS** (Azure App Service, Render, Fly, Vercel + API) | Despliegue desde CI al hacer merge; secretos en el panel del proveedor; BD gestionada con backups automáticos y restauración probada |
| **Contenedores gestionados** (ECS, Cloud Run, AKS) | Imágenes versionadas en un registro; IaC (Terraform/Bicep); solo si la escala o el equipo lo justifican |
| **On-premise del cliente** | Paquete de instalación (compose o instalador) con manual; respaldos a cargo del cliente, con procedimiento entregado; política de actualizaciones |
| **Tiendas de apps** | Builds firmados desde CI; versionado semántico; revisión de permisos del SO |

---

## 16. Documentación viva y ADR

| Documento | Para qué |
|---|---|
| `STACK_TECNOLOGICO.md` | Qué usamos, por qué y cómo (clasificación, arquitectura, diseño, operación) |
| `PLAN_SPRINTS.md` | Iteraciones, estado (⬜ 📝 ✅ 🔨 🔍 🟢), iteración actual, mapa criterio → iteración y bugs |
| `DECISIONES.md` | Decisiones de negocio y producto `D-xx` (Abierta / Adoptada + fecha) |
| `docs/adr/` | Decisiones de **arquitectura**: contexto, opciones, decisión, motivos, consecuencias, estado, fecha y quién aprobó |
| Specs | Contrato de cada iteración, con su Resultado |
| `DEMO.md`, `QA_*.md`, manual de operación | Revisión, evidencia y operación |
| README | Qué es, demo, capturas, cómo levantarlo, calidad y producción |

---

## 17. Perfiles

### 17.1 WEB
- Una sola librería de componentes y **tokens de diseño**; sin colores sueltos. Iconos y gráficos de una sola librería.
- **Usar siempre los componentes de la librería y de `shared/`**, no equivalentes HTML nativos (p. ej. tooltip del componente, no `title=""`).
- **Los 4 estados** en toda vista remota.
- **Responsive:** escritorio, tablet y celular, sin scroll horizontal de página.
- **Convenciones de UX:**
  - en escritorio **sin scroll general**: la vista llena el alto y el scroll va dentro de tarjetas y tablas; si sobra alto, se llena con información útil, no con tarjetas estiradas;
  - tarjetas sin huecos;
  - sin "eyebrow" sobre los títulos;
  - modales y paneles con formulario **persistentes** (se cierran solo con X o Cancelar);
  - pestañas en una línea y con su panel real;
  - banner de inicio común a todos los roles;
  - contraste AA (tonos oscuros para textos secundarios y etiquetas).
- Filtros y selección en la URL; sesión en memoria; nada sensible en `localStorage`.

### 17.2 API
- Cada endpoint documentado (OpenAPI) con su rol requerido. Documentación interactiva solo en desarrollo.
- Validación BOLA en cada ID; límites de tamaño y frecuencia; paginación.
- **Versionado** (`/v1`) cuando hay consumidores externos; cambios compatibles hacia atrás.
- Webhooks e integraciones: firma, reintentos idempotentes y registro.

### 17.3 MOVIL
- Almacenamiento seguro del SO para tokens (Keychain / Keystore).
- Modo sin conexión definido o explícitamente descartado.
- Permisos mínimos; deep links validados; builds firmados en CI.

### 17.4 HEALTH (N3+)
- **Uso previsto** escrito: qué hace y qué **no** hace el sistema (p. ej. "no emite diagnósticos").
- **Clasificación de datos:** identificación, administrativos, clínicos, imágenes, credenciales, auditoría. Cada uno con su protección y retención.
- **Mínimo acceso por contexto clínico:** relación profesional-paciente, centro, estudio. Acceso de emergencia (*break-the-glass*) solo si se define, y siempre auditado.
- **Auditoría clínica:** quién vio, creó, modificó, exportó o imprimió qué, y cuándo. Registros **inmutables**.
- **Identificación inequívoca de paciente** (identificadores y datos de verificación en pantalla). Advertencias ante posible cruce de pacientes.
- **Sin datos reales en desarrollo:** sintéticos o anonimizados con autorización.
- **Cifrado** en tránsito (TLS) y en reposo (BD y respaldos). Retención, eliminación y exportación según la normativa del país.
- **Interoperabilidad desde la arquitectura:** **HL7 FHIR** (versión elegida por proyecto, p. ej. R4 o R5), HL7 v2 si el ecosistema lo exige, terminologías (CIE-10, LOINC, SNOMED CT) definidas. Transformaciones documentadas.
- `CLINICAL_SAFETY.md` si el sistema apoya procesos clínicos: peligros clínicos, controles, verificación y responsable clínico.

### 17.5 IMAGING (DICOM)
- Modelo **Paciente → Estudio → Serie → Instancia**; identificadores (StudyInstanceUID, etc.) sin alterar.
- Definir si el sistema **recibe, almacena, consulta, muestra o transforma** DICOM.
- **DICOMweb** cuando corresponda (QIDO-RS consulta, WADO-RS recuperación, STOW-RS almacenamiento), o DIMSE (C-FIND/C-MOVE/C-STORE) con PACS o modalidades existentes.
- **Metadatos separados de los píxeles** cuando la arquitectura lo requiera; almacenamiento de objetos para volumen.
- **Acceso por estudio o paciente;** auditoría de visualización, descarga, exportación y modificación.
- **Anonimización** con un perfil definido (DICOM PS3.15) para datasets de desarrollo y entrenamiento.
- Visor: rendimiento (carga progresiva), herramientas mínimas definidas en la spec y compatibilidad con los navegadores objetivo.
- Integración documentada con PACS, VNA, RIS y modalidades (worklist, MPPS si aplica).

### 17.6 IA
**Siempre** (LLM o modelos propios):
- **Propósito y límites** escritos: qué puede apoyar y qué **no** decide. En contexto clínico, **supervisión humana obligatoria** y la salida se presenta como apoyo, no como diagnóstico.
- **Trazabilidad de cada resultado:** modelo o proveedor, versión, configuración o prompt, entrada (referencia) y fecha.
- **Versionado** de prompts, configuraciones, modelos y evaluaciones.
- **Evaluación antes de liberar**, con un conjunto de prueba fijo. Se guarda la evidencia.
- **Seguridad:** *prompt injection*, fuga de datos, contenido inseguro, límites de costo y frecuencia.
- **Datos personales o clínicos:** no se envían a proveedores externos sin acuerdo de tratamiento de datos y autorización. Preferir anonimización.
- `AI_SYSTEM_CARD.md`: propósito, datos, modelo, métricas, limitaciones, riesgos, supervisión y responsable.
- Marco de referencia: **NIST AI RMF** (Gobernar, Mapear, Medir, Gestionar) y su perfil de IA generativa.

**Modelos propios, además:**
- **Dataset registrado:** origen, versión, fecha, población, criterios de inclusión y exclusión, anonimización y licencia o autorización.
- **Separación** entrenamiento / validación / prueba, sin fuga entre pacientes.
- **Métricas adecuadas al caso:** sensibilidad, especificidad, falsos positivos y negativos, curvas, calibración, y por subgrupo cuando importe el sesgo.
- **Monitoreo de deriva** y degradación en producción; **vuelta atrás** del modelo.
- Registro de modelos (versión ↔ dataset ↔ evaluación ↔ fecha de liberación ↔ responsable).

### 17.7 REG (N4 o posible dispositivo médico)
- **Evaluación regulatoria formal** por producto y mercado, hecha por un responsable competente, **antes** de construir. La IA no la decide.
- Referencias de proceso: **IEC 62304** (ciclo de vida del software de dispositivos médicos), **ISO 14971** (gestión de riesgos), **ISO 13485** (sistema de calidad), **IEC 82304-1** (software de salud) y **IEC 62366-1** (usabilidad), según corresponda.
- **Trazabilidad completa:** requisito → diseño → implementación → verificación → validación → release.
- **Control de cambios** formal, gestión de riesgos viva, evidencias por release y gestión de incidentes y correcciones (CAPA).
- **Nunca declarar cumplimiento o certificación** sin evaluación formal.

---

## 18. Stacks de referencia y reglas por tecnología

La elección final se registra en `STACK_TECNOLOGICO.md`. Estas son reglas mínimas por tecnología para incluir en `.cursorrules`.

### 18.1 Stack validado (web B2B, N2: RIACS LMS)
React 19 + TypeScript + Vite · HeroUI v3 + Tailwind 4 · TanStack Query y Table · React Router · Lucide · Recharts | ASP.NET Core (.NET LTS) + EF Core + Identity/JWT + Serilog + Hangfire + QuestPDF | SQL Server (Developer local, Express en el piloto) | Caddy | Docker Compose sobre AWS Lightsail | xUnit + Playwright + axe.

### 18.2 Reglas por tecnología

| Tecnología | Reglas clave |
|---|---|
| **React + TS** | `strict`; componentes funcionales; features con barrel; TanStack Query para datos remotos (no `useEffect` para fetch); query keys por feature; rutas centralizadas (`paths`, `lazyPages`, `routes`); no `Date.now()` en render (usar estado); lint de hooks |
| **Vue 3 + TS** | Composition API + `<script setup>`; Pinia; TanStack Query o equivalente; features por dominio |
| **Angular** | Standalone components; signals; servicios por dominio; interceptores para auth |
| **Tailwind** | Tokens en `@theme`; clases compartidas para patrones repetidos; sin valores arbitrarios repetidos |
| **ASP.NET Core** | Controladores delgados; servicios por dominio; políticas de autorización; ProblemDetails; `AsNoTracking` + proyección; migraciones EF; `TimeProvider` inyectado para tests; Serilog; health checks; tests con `WebApplicationFactory` y BD real |
| **Node (NestJS/Express)** | Módulos por dominio; validación con esquemas (zod o class-validator); ORM con migraciones (Prisma o TypeORM); helmet y rate limiting; errores centralizados |
| **Python (FastAPI)** | Routers por dominio; Pydantic para contratos; SQLAlchemy 2 + Alembic; dependencias para auth; `pytest` con BD real; `ruff` + `mypy`; `uvicorn` detrás de un proxy |
| **SQL Server** | Migraciones; índices para filtros frecuentes; Express hasta 10 GB por base (mover a Standard si se acerca); backups con CHECKSUM + VERIFYONLY |
| **PostgreSQL** | Migraciones; índices y `EXPLAIN` en consultas críticas; `pg_dump` o PITR para respaldos |
| **React Native / Expo** | Almacenamiento seguro; navegación tipada; EAS build desde CI |
| **ML (Python)** | Entornos reproducibles (lockfile); datos fuera del repo; seeds fijas; tracking de experimentos (MLflow u otro); evaluación versionada |
| **Docker** | Imágenes multi-stage; usuario no root; health checks; sin secretos en la imagen; límites de memoria en producción |

---

## 19. Errores frecuentes

| Problema | Prevención |
|---|---|
| Scripts de shell versionados desde Windows **sin permiso de ejecución**: los jobs fallan en silencio | `git update-index --chmod=+x` al crearlos; `core.fileMode true` en el servidor |
| `docker compose exec -T` consume la entrada estándar de un script interactivo | `< /dev/null` en cada `exec` dentro de scripts |
| Variables de la sesión **tapan las del `.env`** al interpolar el compose | Al cambiar el `.env` desde un script, exportar también la variable |
| `process.exit()` en Node sobre Windows con conexiones abiertas | `process.exitCode = n` |
| Primer `git clone` falla por la huella de GitHub | `ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts` en el setup |
| Comandos largos en Windows (~32 KB) | Lotes por tamaño |
| Heredocs largos que fallan en bash | Escribir el script a un archivo temporal |
| Formateador sin configuración del proyecto que reformatea todo | No correrlo; revisar el tamaño del diff |
| Consultas N+1 que aparecen con volumen | Datos de carga + medición de rendimiento; cálculos en lote |
| `\r` al leer salidas en Windows | `tr -d '\r\n'` |
| Pestañas sin panel (`aria-controls` inválido) | Contenido dentro del panel de la pestaña |
| Etiquetas de estado con poco contraste | Tonos `*-strong` para texto sobre fondos suaves |
| Cookie de sesión `Secure` sin HTTPS: el login no funciona en el servidor | HTTPS desde el primer despliegue (sslip.io mientras no haya dominio) |
| Credenciales pegadas en el chat | No usarlas; recomendar rotarlas y activar MFA |

---

## 20. Plantillas

### 20.1 Spec de iteración
```markdown
# Sprint XX · Iteración <id> — <Nombre>
**Estado:** 📝 Spec en borrador · **Linear:** <ID>
**Referencias:** documento funcional §…, RB-xx, STACK §…, perfiles activos, iteraciones relacionadas
---
## Objetivo
## Historias de usuario (por rol)
## Alcance (backend · frontend · datos demo)
## Modelo de datos (migración <Nombre>)
## API (método, ruta, rol, request/response, errores)
## Seguridad y privacidad (autorización por recurso, datos por rol, auditoría)
## Riesgos (técnicos; clínicos si HEALTH)
## Criterios de aceptación (numerados, verificables; el último es "Calidad")
## Plan de pruebas (backend · E2E por rol · negativos · regresión)
## Fuera de alcance
## Decisiones para aprobar
1. **<tema>:**
   - **a)** … *(Recomendada: porqué.)*
   - **b)** …
## Resultado (al cerrar: qué se entregó · verificación criterio por criterio · bugs · deuda)
```

### 20.2 Tarjeta
```
Título: [<id>] <Nombre>   Label: Feature | Improvement | Bug   Milestone: Sprint N — <nombre>
<objetivo en una línea>
Alcance
- …
Criterios de aceptación
- …
- Tests backend y E2E en verde; revisión visual a 1920, 1440 y 390 px.
```

### 20.3 ADR
```markdown
# ADR-0001 — <Título>
**Estado:** Propuesta | Aceptada | Reemplazada por ADR-xxxx · **Fecha:** · **Aprobó:**
## Contexto
## Opciones consideradas
## Decisión
## Motivos
## Consecuencias (beneficios, costos, riesgos)
```

### 20.4 Definición de Terminado
- [ ] Criterios de aceptación cumplidos.
- [ ] Datos reales en la BD.
- [ ] Autorización por rol y recurso, y reglas RB-xx.
- [ ] 4 estados y errores legibles.
- [ ] Auditoría si aplica.
- [ ] Sobrevive a la recarga y al reinicio.
- [ ] Probado con todos los roles.
- [ ] Build, lint, typecheck, tests, E2E y CI en verde.
- [ ] Consola y logs limpios.
- [ ] Revisión visual en 3 anchos.
- [ ] Accesibilidad sin violaciones graves.
- [ ] Datos demo ampliados y E2E limpiados.
- [ ] Documentación al día (spec, PLAN, STACK, DECISIONES, ADR).
- [ ] Threat model y registro de riesgos actualizados (N3+).
- [ ] Vuelta atrás conocida para cambios operacionales.

### 20.5 `CLAUDE.md`
```markdown
# <Proyecto>
Las reglas del proyecto viven en `.cursorrules` (raíz) y el stack en `docs/STACK_TECNOLOGICO.md`. Leer ambos antes de cualquier tarea y cumplirlos siempre.
Plan y estado: `docs/PLAN_SPRINTS.md`. Decisiones: `docs/DECISIONES.md`. Metodología: `docs/ESTANDAR_DESARROLLO_SDD_IA.md`.
```

### 20.6 Registro de riesgos (N3+)
| ID | Riesgo | Tipo (técnico / clínico / privacidad) | Probabilidad | Impacto | Control | Verificación | Estado |
|---|---|---|---|---|---|---|---|

### 20.7 Modelo de amenazas breve (N2+)
Activos · actores y límites de confianza · amenazas por componente (STRIDE) · controles · riesgos residuales.

### 20.8 CI mínima (`.github/workflows/ci.yml`, ejemplo React + .NET + SQL Server)
```yaml
name: ci
on: [pull_request]
jobs:
  backend:
    runs-on: ubuntu-latest
    services:
      db:
        image: mcr.microsoft.com/mssql/server:2022-latest
        env: { ACCEPT_EULA: "Y", MSSQL_SA_PASSWORD: "${{ secrets.CI_SQL_PASSWORD }}" }
        ports: ["1433:1433"]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-dotnet@v4
        with: { dotnet-version: "10.0.x" }
      - run: dotnet build backend && dotnet test backend
      - run: dotnet list backend package --vulnerable --include-transitive
  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: cd frontend && npm ci && npm run lint && npm run build && npm audit --omit=dev --audit-level=high
```

---

## 21. Prompt de arranque

```
Vamos a iniciar el proyecto <NOMBRE>. Sigue docs/ESTANDAR_DESARROLLO_SDD_IA.md (adjunto) al pie de la letra.
El documento funcional está en docs/referencias/<archivo>.

Haz la Fase 0 (sección 4), paso a paso, esperando mi aprobación en cada uno:
1. Dudas y ambigüedades como decisiones D-xx.
2. Clasificación del proyecto (sección 2): nivel de riesgo, perfiles y artefactos.
3. Contexto del sistema, stack y arquitectura con justificación (y ADR si N2+).
4. .cursorrules y CLAUDE.md según el stack (sección 18) y los perfiles activos.
5. PLAN_SPRINTS, LINEAR_ESTRUCTURA con todas las tarjetas, DECISIONES, README, .env.example y CI.
6. Tarjeta de la primera iteración (0A-1).

Respóndeme en español, breve. Spec aprobada antes de código; una iteración = tarjeta = rama = PR;
nunca merge ni push a main; prueba todo en vivo con todos los roles, consola limpia y capturas a 1920/1440/390 px.
```

---

## 22. Checklists

**Arranque:**
- [ ] Documento funcional en `docs/referencias/`.
- [ ] Clasificación aprobada.
- [ ] STACK, `.cursorrules`, `CLAUDE.md`, PLAN, DECISIONES, tarjetas, README, `.env.example` y CI.
- [ ] Artefactos del nivel (ADR, threat model, riesgos, etc.).
- [ ] GitHub + Linear conectados; `gh auth login`.
- [ ] Protección de `main`.
- [ ] Medios, datasets y claves **fuera** del repositorio.

**Cada iteración:**
- [ ] Rama verificada contra `origin/main`.
- [ ] Anterior 🟢.
- [ ] Spec con decisiones → aprobación.
- [ ] Datos → backend → tests → frontend → rebuild → demo → E2E → revisión en vivo y visual → suite completa → limpieza.
- [ ] Resultado → PLAN 🔍 → PR con CI en verde.
- [ ] Ajustes en la misma rama.
- [ ] Merge (humano) → `main` → despliegue → tarjeta siguiente.

**Antes de producción:**
- [ ] QA integral e informe.
- [ ] Ensayo local en modo producción.
- [ ] Restauración probada.
- [ ] Manual de operación.
- [ ] Destino exclusivo y protegido.
- [ ] Secretos generados en el destino.
- [ ] Respaldo diario y alerta.
- [ ] Smoke test.
- [ ] Evaluación regulatoria cerrada (REG).

---

## 23. Referencias externas

Se usan como **referencias para definir controles internos**, no como declaración de cumplimiento. Hay que verificar la versión vigente de cada una al iniciar un proyecto.
- **Seguridad:** OWASP ASVS · OWASP API Security Top 10 · NIST SP 800-218 (SSDF).
- **Gestión de seguridad y privacidad:** ISO/IEC 27001 · ISO/IEC 27701.
- **Software médico:** IEC 62304 · ISO 14971 · ISO 13485 · IEC 82304-1 · IEC 62366-1.
- **IA:** NIST AI RMF 1.0 y perfil de IA generativa · ISO/IEC 42001.
- **Interoperabilidad:** HL7 FHIR · HL7 v2 · DICOM / DICOMweb (PS3.18) · perfiles de anonimización DICOM (PS3.15).
- **Accesibilidad:** WCAG 2.1 / 2.2 AA.
