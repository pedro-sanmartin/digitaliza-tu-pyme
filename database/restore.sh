#!/usr/bin/env bash
# Restauración de un respaldo de backup.sh con pg_restore de PostgreSQL 17 (spec 5B-1, D-25).
#
# Uso:
#   TARGET_DATABASE_URL='postgresql://usuario:clave@host:puerto/base' ./database/restore.sh archivo.dump --confirmar
#
# REEMPLAZA las tablas de la base de destino por las del respaldo (--clean), en una sola transacción:
# si algo falla, la base queda como estaba. Sin --confirmar no hace nada.
set -euo pipefail

file="${1:-}"
if [[ -z "$file" || ! -f "$file" ]]; then
  echo "Error: indica un archivo de respaldo que exista (creado con backup.sh)." >&2
  exit 1
fi
file="$(cd "$(dirname "$file")" && pwd)/$(basename "$file")"
cd "$(dirname "$0")"
source ./_common.sh

if [[ -z "${TARGET_DATABASE_URL:-}" ]]; then
  echo "Error: falta TARGET_DATABASE_URL (la base donde quieres restaurar)." >&2
  exit 1
fi
if [[ "${2:-}" != "--confirmar" ]]; then
  echo "Esto reemplazará los datos de $(safe_url "$TARGET_DATABASE_URL") por los de $file."
  echo "Si estás seguro, vuelve a ejecutarlo agregando --confirmar al final."
  exit 1
fi
require_docker

url="$(libpq_url "$TARGET_DATABASE_URL")"
echo "Restaurando $file en $(safe_url "$TARGET_DATABASE_URL")…"
pg_tool pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --exit-on-error \
  --dbname="$url" <"$file"
echo "Listo: restauración completa."
