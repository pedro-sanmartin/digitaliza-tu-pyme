# Publicar la demo (Railway + Vercel)

Manual paso a paso para publicar DigitalizaTuPyme con las cuentas **Hobby** de Railway (API y base de datos) y Vercel (frontend), ambas conectadas a la cuenta personal de GitHub `pedro-sanmartin` (spec 5B-1). Sin dinero real: WebPay usa el ambiente de integración de Transbank y Mercado Pago la pasarela de demostración (D-03).

**Cuentas.** Railway y Vercel bastan para publicar. Las apps que ya tienes en esas cuentas **no se tocan**: aquí se crea un proyecto nuevo en cada una. Sentry, Google Analytics 4, UptimeRobot y Cloudinary son opcionales y gratuitos; sin ellos la demo funciona igual.

**Costo.** Vercel Hobby es gratis (uso no comercial, suficiente para una demo). Railway Hobby cuesta USD 5 al mes e incluye USD 5 de consumo, que normalmente alcanzan para la API, la base y los tres jobs de esta demo. El paso 1.7 pone un tope para que nunca cobre más.

**Estado.** La demo se publicó así el 2026-12-22, por línea de comandos (sección 5): https://digitalizatupyme.vercel.app y https://digitalizatupyme-api.up.railway.app. Este manual describe esos mismos pasos en el panel web.

```
Navegador ──► Vercel (frontend, mismo origen)
                 └── /api/* ──rewrite──► Railway: API Node ──► Railway: PostgreSQL 17
                                          Railway: 3 jobs programados ─┘
```

El rewrite está en `frontend/vercel.json` (D-24): el navegador solo habla con Vercel, así la cookie de sesión es del mismo sitio y no hace falta CORS.

---

## 1. Railway: base de datos y API

Railway ya no lee la configuración desde archivos del repositorio ("Config as Code" quedó obsoleto): cada servicio se configura en su pestaña **Settings**, con los valores de este manual.

### 1.1 Proyecto y base de datos
1. En [railway.com](https://railway.com), **New Project → Empty Project**. Nómbralo `digitalizatupyme`.
2. **+ Create → Database → PostgreSQL**. La plantilla crea PostgreSQL **18**, y el proyecto usa **17** (desarrollo, CI y `database/backup.sh`). Antes de cargar datos:
   1. en el servicio `Postgres`, **Settings → Source → Image**, cambia la imagen a `ghcr.io/railwayapp-templates/postgres-ssl:17`;
   2. borra el volumen que creó la plantilla (los datos de la versión 18 no abren en la 17) y crea uno nuevo montado en `/var/lib/postgresql/data`;
   3. redespliega el servicio. En **Deployments → Logs** debe aparecer `PostgreSQL 17.x … ready to accept connections`. Si el primer despliegue falla sin logs, redespliega una vez más.

### 1.2 Servicio de la API
1. **+ Create → GitHub Repo →** `pedro-sanmartin/digitaliza-tu-pyme`. Si Railway pide permisos, autoriza **solo ese repositorio** con la cuenta `pedro-sanmartin`.
2. En el servicio nuevo, **Settings**:

   | Ajuste | Valor |
   | --- | --- |
   | Service name | `api` |
   | Source → Root Directory | `/backend` |
   | Source → Branch | `main` |
   | Watch Paths | `/backend/**` (un cambio solo del frontend no redespliega la API) |
   | Build → Builder | Railpack |
   | Build → Custom Build Command | `npm run build` |
   | Deploy → Pre-deploy Command | `npm run db:deploy` (aplica las migraciones antes de cada despliegue) |
   | Deploy → Custom Start Command | `npm start` |
   | Deploy → Healthcheck Path | `/health/ready`, con timeout de 120 s |
   | Deploy → Restart Policy | On Failure, 5 reintentos |

### 1.3 Variables de la API
En **Variables → Raw Editor**, pega esto y completa lo que va entre `<>`:

```env
NODE_ENV=production
TRUST_PROXY=1
LOG_LEVEL=info
PORT=8080
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_SECRET=<secreto 1>
JWT_REFRESH_SECRET=<secreto 2, distinto del 1>
APP_ORIGIN=https://<tu-proyecto>.vercel.app
```

- `${{Postgres.DATABASE_URL}}` es una referencia: Railway la reemplaza por la URL interna de la base. Si tu servicio de base no se llama `Postgres`, usa su nombre.
- Genera cada secreto con `openssl rand -base64 48` (Git Bash) o con `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`. La API **no arranca** con secretos de menos de 32 bytes, iguales entre sí o con el valor de ejemplo.
- `APP_ORIGIN` es la URL del frontend en Vercel (paso 2). Si aún no la sabes, usa `https://digitalizatupyme.vercel.app` y corrígela después.
- `PORT=8080` fija el puerto en el mismo valor que el dominio público (paso 1.4). **No** hace falta `API_PUBLIC_URL`: el retorno de WebPay y de Mercado Pago usa `APP_ORIGIN` y entra por el rewrite de Vercel.

Opcionales:

| Variable | Para qué |
| --- | --- |
| `SENTRY_DSN` | Errores del servidor en Sentry (paso 3.1). Vacía = el SDK ni se carga. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Subir fotos de productos (las tres o ninguna). Sin ellas, la subida responde "no disponible" y las fotos de la demo se ven igual. |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Solo para usar el sandbox real de Mercado Pago (token `TEST-…`). Vacías = pasarela de demostración propia. |

### 1.4 Dominio público
1. **Settings → Networking → Generate Domain**, puerto **8080**, y cambia el nombre a `digitalizatupyme-api`, para quedar en **`https://digitalizatupyme-api.up.railway.app`**. Ese es el destino del rewrite en `frontend/vercel.json`.
2. Si ese nombre está tomado, usa otro y cambia la URL en las dos reglas de `rewrites` de `frontend/vercel.json`, en un PR.
3. Despliega (**Deploy**) y abre `https://digitalizatupyme-api.up.railway.app/health/ready`: debe responder `{"status":"ok","db":"ok"}`.

### 1.5 Acceso temporal a la base y carga de la demo
La base de Railway no trae URL pública. Para cargar datos o respaldar desde tu computador, abre un acceso temporal y ciérralo al terminar:

1. En el servicio `Postgres`, **Settings → Networking → TCP Proxy**, puerto `5432`. Railway muestra un dominio como `xxxx.proxy.rlwy.net:12345`.
2. Copia la variable `DATABASE_URL` del servicio `Postgres` y cambia `postgres.railway.internal:5432` por ese dominio y puerto. Esa es la `<URL temporal>`.
3. En Git Bash:

   ```bash
   cd backend
   DATABASE_URL='<URL temporal>' DEMO_PASSWORD='<contraseña de la demo>' SUPPORT_PASSWORD='<contraseña de soporte>' npm run db:seed
   DATABASE_URL='<URL temporal>' npm run db:seed:piloto    # opcional: las 20 tiendas de ejemplo (docs/KPIS_PILOTO.md)
   DATABASE_URL='<URL temporal>' npm run kpis -- --piloto  # opcional: medir los KPIs
   ```

4. Borra el TCP Proxy. Así la base vuelve a quedar accesible solo desde los servicios del proyecto.

Las variables escritas en el comando tienen prioridad sobre `backend/.env`. En una demo pública define contraseñas propias y guárdalas **fuera del repositorio** (`docs/DEMO.md`); son las mismas que usa el job `job-demo` (paso 1.6). Sin `DEMO_PASSWORD` se usa la contraseña documentada, que cualquiera puede leer en el repositorio.

### 1.6 Jobs programados
Son tres servicios más, del mismo repositorio, que corren y terminan. Cada uno se crea con **+ Create → GitHub Repo →** el mismo repositorio, y en **Settings** lleva los mismos valores de la API para Root Directory (`/backend`), Branch, Watch Paths, Builder y Build Command, más estos:

| Servicio | Custom Start Command | Cron Schedule (UTC) | Qué hace |
| --- | --- | --- | --- |
| `job-suscripciones` | `node dist/jobs/run-expire-subscriptions.js` | `5 7 * * *` (04:05 en Chile en verano) | Vence los planes pagados con término pasado y vuelve la tienda al plan gratuito. |
| `job-pagos` | `node dist/jobs/run-reconcile-payments.js` | `15 * * * *` (cada hora) | Concilia con la pasarela los pagos pendientes de más de 10 minutos. |
| `job-demo` | `node dist/jobs/run-reset-demo.js` | `0 7 * * *` (04:00 en Chile en verano) | Restablece la Panadería Doña Rosa con ventas de hoy y borra los cambios de los visitantes (spec 5B-2). No toca las tiendas de ejemplo ni otras cuentas. |

- **Restart Policy:** Never, sin Pre-deploy Command, sin healthcheck y sin dominio.
- **Variables** de los tres: `DATABASE_URL=${{Postgres.DATABASE_URL}}` y `NODE_ENV=production`. `job-demo` lleva además `DEMO_MODE=true`, `DEMO_PASSWORD` y `SUPPORT_PASSWORD`, con las contraseñas del paso 1.5. Sin ellas termina en error sin tocar datos.
- Para probar un job sin esperar su horario: en el servicio, **Cron → Run now** (o `railway cron run`, sección 5). Cada corrida queda registrada en la tabla `ejecuciones_job`.

### 1.7 Tope de gasto y respaldos
- **Workspace → Settings → Usage → Usage Limits:** define un aviso (por ejemplo USD 5) y un tope duro (por ejemplo USD 10). Al alcanzar el tope, Railway detiene los servicios en vez de cobrar más.
- **Respaldos:** en el servicio PostgreSQL, pestaña **Backups**, activa los respaldos programados si tu plan los incluye. En cualquier caso, `database/backup.sh` respalda la base desde tu computador con la URL temporal del paso 1.5 (ver `database/README.md`, probado con restauración).

---

## 2. Vercel: frontend

1. En [vercel.com](https://vercel.com), **Account Settings → Authentication**, conecta GitHub con la cuenta `pedro-sanmartin`. Sin esa conexión, Vercel no puede enlazar el repositorio.
2. **Add New → Project → Import** `pedro-sanmartin/digitaliza-tu-pyme`.
3. **Project Name:** `digitalizatupyme`, para quedar en `https://digitalizatupyme.vercel.app`. Si está tomado, Vercel propone otro: anótalo para `APP_ORIGIN`.
4. **Root Directory:** `frontend`. El framework (Vite), el build y la salida vienen en `frontend/vercel.json`.
5. **Environment Variables** (todas opcionales; las `VITE_*` quedan dentro del sitio público, así que **nunca pongas secretos**):

   | Variable | Para qué |
   | --- | --- |
   | `VITE_SENTRY_DSN` | Errores del navegador en Sentry (paso 3.1). Vacía = el SDK ni se descarga. |
   | `VITE_GA_MEASUREMENT_ID` | Google Analytics 4 (`G-…`, paso 3.2). Con ella aparece el banner de cookies y GA4 solo se carga si la persona acepta. Vacía = sin banner ni scripts de Google. |
   | `VITE_CONTACT_EMAIL`, `VITE_SUPPORT_WHATSAPP`, `VITE_INSTAGRAM_URL`, `VITE_FACEBOOK_URL` | Contacto y redes del pie de la landing. Vacías = ese enlace no se muestra (decisión 2a de 5B-1). WhatsApp en formato internacional, p. ej. `+56912345678`. |

6. **Settings → Environment Variables:** marca **Automatically expose System Environment Variables**. Así Sentry recibe el commit desplegado (`VITE_VERCEL_GIT_COMMIT_SHA`) como versión.
7. **Deploy.** Vercel publica cada push a `main` y crea un *preview* por PR.
8. Si la URL final no es la que pusiste en `APP_ORIGIN` (paso 1.3), corrígela en Railway y redespliega la API.

> Los *previews* de Vercel tienen otra URL: ahí la página carga, pero el inicio de sesión no se mantiene, porque la API solo acepta la cookie desde `APP_ORIGIN`. Para revisar con sesión, usa la URL de producción.

---

## 3. Observabilidad (opcional)

### 3.1 Sentry
1. Crea una cuenta gratuita en [sentry.io](https://sentry.io) y dos proyectos: **Node.js** (`digitalizatupyme-api`) y **Vue** (`digitalizatupyme-web`).
2. Copia el **DSN** de cada uno: el de Node en `SENTRY_DSN` (Railway) y el de Vue en `VITE_SENTRY_DSN` (Vercel). Redespliega ambos.
3. Qué se envía: solo errores 500 del servidor y errores del navegador, sin rastreo de rendimiento. No se envían la IP ni el usuario; además, antes de enviar se quitan las cookies, los encabezados de autorización, el cuerpo de la petición y la parte `?…` de las URL. En los errores del servidor, los ids de la ruta se reemplazan por `:id`.

### 3.2 Google Analytics 4
1. En [analytics.google.com](https://analytics.google.com), **Administrar → Crear → Propiedad**, y luego un **flujo de datos web** con la URL de Vercel.
2. Copia el **ID de medición** (`G-XXXXXXXXXX`) en `VITE_GA_MEASUREMENT_ID` (Vercel) y redespliega.
3. Al entrar, el sitio pregunta "¿Aceptas cookies de analítica?". Solo si se acepta se carga `gtag.js` y se envían las visitas (sin la parte `?…` de la URL) y los eventos `onboarding_*`. "Preferencias de cookies", en el pie, permite cambiar la elección.

### 3.3 UptimeRobot (disponibilidad, meta ≥ 99,5 %)
1. Crea una cuenta gratuita en [uptimerobot.com](https://uptimerobot.com).
2. **New Monitor → HTTP(s)**, cada 5 minutos:
   - `API`: `https://digitalizatupyme-api.up.railway.app/health/live`
   - `Web`: `https://<tu-proyecto>.vercel.app/`
3. Agrega tu correo como contacto de alerta. El porcentaje de disponibilidad se lee en el panel (ver `docs/KPIS_PILOTO.md`).

---

## 4. Revisión después de publicar

- [ ] `https://digitalizatupyme-api.up.railway.app/health/ready` responde `ok`.
- [ ] La landing carga en `https://<tu-proyecto>.vercel.app` y `/terminos` y `/privacidad` muestran el aviso de texto de demostración.
- [ ] Iniciar sesión con la cuenta demo (`docs/DEMO.md`): el Inicio muestra ventas y pedidos, y al recargar la página la sesión sigue.
- [ ] La vitrina `/t/panaderia-dona-rosa` permite enviar un pedido, y aparece en Pedidos.
- [ ] En **Mi cuenta → Mi plan**, pagar con WebPay con la tarjeta de prueba del `README.md` vuelve a la app con el pago aprobado. Mercado Pago (demostración) también.
- [ ] Con GA4 configurado: el banner aparece y, en DevTools → *Network*, no hay solicitudes a `googletagmanager.com` hasta aceptar.
- [ ] Con Sentry configurado: la consola del navegador queda sin errores y Sentry no muestra eventos inesperados.
- [ ] En Railway, después de su horario, cada job aparece como *Completed*. Al día siguiente de publicar, el Inicio de la demo muestra ventas de ese día (lo hace `job-demo`).
- [ ] Lighthouse móvil sobre la URL publicada (DevTools → *Lighthouse* → *Mobile*): rendimiento > 90 y carga < 3 s (`docs/KPIS_PILOTO.md`).
- [ ] Hacer un primer respaldo con `database/backup.sh` (con el acceso temporal del paso 1.5) y guardarlo fuera del repositorio.

---

## 5. Vía por línea de comandos

Es la vía que se usó el 2026-12-22. Pide iniciar sesión una vez en cada herramienta y después no necesita el panel. Instala las herramientas oficiales con `npm install -g @railway/cli vercel`.

**Railway** (`railway login`, luego `railway link` al proyecto `digitalizatupyme`):
- Los ajustes de la tabla 1.2 y 1.6 se aplican con la mutación `serviceInstanceUpdate` de la API de Railway (`railway api`, o el explorador GraphQL de railway.com). Los campos se llaman `rootDirectory`, `watchPatterns`, `builder`, `buildCommand`, `preDeployCommand`, `startCommand`, `healthcheckPath`, `healthcheckTimeout`, `restartPolicyType`, `restartPolicyMaxRetries` y `cronSchedule`. El campo `railwayConfigFile` ya no se acepta.
- Variables: `railway variables --service api --set "NODE_ENV=production"`. Para una contraseña, pásala desde un archivo o por la entrada estándar, nunca escrita en el comando ni en el historial.
- Dominio: `serviceDomainCreate` y luego `serviceDomainUpdate` con el nombre `digitalizatupyme-api` y `targetPort` 8080.
- Acceso temporal a la base (paso 1.5): `railway tcp-proxy create --port 5432 --service Postgres`; al terminar, bórralo.
- Jobs: `railway cron list` muestra los horarios y `railway cron run --service job-demo --yes` corre uno al momento.
- Tope de gasto: mutación `usageLimitSet` con `softLimitDollars` y `hardLimitDollars`.

**Vercel** (`vercel login`). En Git Bash, antepone `MSYS_NO_PATHCONV=1` a `vercel api`, para que no convierta las rutas `/v…` en rutas de Windows:
- Crear el proyecto: `POST /v11/projects` con `name`, `framework: "vite"`, `rootDirectory: "frontend"` y `gitRepository: { type: "github", repo: "pedro-sanmartin/digitaliza-tu-pyme" }`.
- Variables de sistema: `PATCH /v9/projects/<id>` con `autoExposeSystemEnvs: true`.
- Primer despliegue: `POST /v13/deployments` con `gitSource: { type: "github", repoId: <id del repositorio>, ref: "main" }`. Después, cada push a `main` despliega solo.
