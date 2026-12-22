# Respaldos de la base de datos

Scripts para respaldar y restaurar la base PostgreSQL de DigitalizaTuPyme (spec 5B-1, D-25). Usan `pg_dump`, `pg_restore` y `psql` de **PostgreSQL 17** desde la imagen oficial de Docker (`postgres:17-alpine`), así que solo necesitas Docker Desktop abierto. Se ejecutan con Git Bash en Windows, o con la terminal en macOS y Linux.

| Script | Qué hace |
| --- | --- |
| `backup.sh` | Crea un respaldo comprimido (formato *custom* de `pg_dump`) de la base de `DATABASE_URL`. |
| `restore.sh` | Restaura un respaldo en la base de `TARGET_DATABASE_URL`. **Reemplaza** sus tablas, en una sola transacción: si algo falla, la base queda como estaba. |
| `count-rows.sh` | Cuenta las filas de cada tabla, para comparar una base con su restauración. |

Las URL pueden ser las mismas que usa Prisma: los scripts quitan `?schema=public` y cambian `localhost` por `host.docker.internal`, porque las herramientas corren dentro de un contenedor. Los mensajes nunca muestran la contraseña.

## Respaldar

```bash
DATABASE_URL='postgresql://usuario:clave@host:puerto/base' ./database/backup.sh
```

El respaldo queda en `database/backups/digitalizatupyme-AAAAMMDD-HHMMSS.dump`. Esa carpeta está en `.gitignore`: **nunca subas un respaldo al repositorio**, porque contiene datos personales. También puedes indicar el archivo: `./database/backup.sh ~/respaldos/demo.dump`.

Para respaldar la base de **Railway**, que no trae URL pública, abre un acceso temporal (`deploy/README.md` §1.5):

1. en el servicio `Postgres`, **Settings → Networking → TCP Proxy**, puerto `5432` (o `railway tcp-proxy create --port 5432 --service Postgres`);
2. toma la `DATABASE_URL` del servicio y cambia `postgres.railway.internal:5432` por el dominio y puerto del proxy (por ejemplo `xxxx.proxy.rlwy.net:12345`);
3. corre `backup.sh` con esa URL y guarda el archivo fuera del repositorio;
4. borra el TCP Proxy.

La URL interna `postgres.railway.internal` solo funciona dentro de Railway. Así se hizo el primer respaldo de la demo publicada, el 2026-12-22.

## Restaurar

```bash
TARGET_DATABASE_URL='postgresql://usuario:clave@host:puerto/base' ./database/restore.sh database/backups/archivo.dump --confirmar
```

Sin `--confirmar`, el script solo explica lo que haría y no toca nada. Para restaurar en una base nueva, créala primero. En la base local de desarrollo:

```bash
docker exec digitalizatupyme-db psql -U postgres -c "CREATE DATABASE restauracion"
```

## Respaldos automáticos en Railway

Además de estos scripts, Railway puede respaldar el volumen de PostgreSQL de forma programada: en el servicio de la base, pestaña **Backups**, activa los respaldos diarios si tu plan los incluye. Antes de una migración riesgosa o de cargar datos de ejemplo, haz igual un respaldo manual con `backup.sh`.

## Prueba de restauración (2026-12-21)

Procedimiento ejecutado sobre la base local de desarrollo (`digitalizatupyme`, con la semilla demo y el uso de las pruebas manuales):

1. `backup.sh database/backups/prueba.dump` creó un respaldo de 104 963 bytes.
2. Se creó la base vacía `dtp_restore_check` y `restore.sh … --confirmar` la restauró.
3. `count-rows.sh` sobre las dos bases dio **los mismos conteos en las 17 tablas**:

   | Tabla | Filas | Tabla | Filas |
   | --- | ---: | --- | ---: |
   | `_prisma_migrations` | 9 | `pagos` | 7 |
   | `auditoria` | 74 | `planes` | 2 |
   | `categorias` | 3 | `productos` | 6 |
   | `detalle_ventas` | 415 | `sesiones` | 102 |
   | `ejecuciones_job` | 5 | `suscripciones` | 5 |
   | `encuestas_nps` | 0 | `tickets_soporte` | 3 |
   | `inventarios` | 6 | `tiendas` | 2 |
   | `movimientos_inventario` | 5 | `usuarios` | 5 |
   |  |  | `ventas` | 292 |

4. Una segunda restauración sobre la base ya poblada (`--clean`) volvió a dar los mismos conteos.
5. Sin `--confirmar`, `restore.sh` no hizo cambios. Al terminar se borraron la base de prueba y el respaldo.
