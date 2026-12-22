#!/usr/bin/env bash
# Funciones compartidas por backup.sh y restore.sh (spec 5B-1, D-25).
# Las herramientas de PostgreSQL 17 vienen de la imagen oficial de Docker: no hay que instalar nada.

PG_IMAGE="${PG_IMAGE:-postgres:17-alpine}"

# Adapta una URL de Prisma para libpq: quita parámetros que pg_dump no entiende (schema, connection_limit…)
# y, como las herramientas corren dentro de un contenedor, cambia localhost por host.docker.internal.
libpq_url() {
  local url="$1"
  url="$(printf '%s' "$url" | sed -E 's/([?&])(schema|connection_limit|pool_timeout|pgbouncer)=[^&]*&?/\1/g; s/[?&]$//')"
  url="$(printf '%s' "$url" | sed -E 's#@(localhost|127\.0\.0\.1)([:/])#@host.docker.internal\2#')"
  printf '%s' "$url"
}

# Muestra la URL sin la contraseña, para los mensajes.
safe_url() {
  printf '%s' "$1" | sed -E 's#(//[^:/@]*):[^@]*@#\1:***@#'
}

pg_tool() {
  docker run --rm -i --add-host=host.docker.internal:host-gateway "$PG_IMAGE" "$@"
}

require_docker() {
  if ! docker info >/dev/null 2>&1; then
    echo "Error: Docker no está disponible. Abre Docker Desktop y vuelve a intentarlo." >&2
    exit 1
  fi
}
