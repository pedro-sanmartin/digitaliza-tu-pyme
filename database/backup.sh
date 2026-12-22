#!/usr/bin/env bash
# Respaldo de la base de datos con pg_dump de PostgreSQL 17 (spec 5B-1, D-25).
#
# Uso:
#   DATABASE_URL='postgresql://usuario:clave@host:puerto/base' ./database/backup.sh [archivo.dump]
#
# Sin archivo, guarda en database/backups/digitalizatupyme-AAAAMMDD-HHMMSS.dump (carpeta ignorada por git).
# Formato "custom" de pg_dump: comprimido y restaurable con restore.sh.
set -euo pipefail
# Un archivo indicado se resuelve desde la carpeta en que se ejecuta el comando.
if [[ -n "${1:-}" ]]; then
  mkdir -p "$(dirname "$1")"
  out="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
fi
cd "$(dirname "$0")"
source ./_common.sh

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Error: falta DATABASE_URL (la URL de la base que quieres respaldar)." >&2
  exit 1
fi
require_docker

out="${out:-backups/digitalizatupyme-$(date +%Y%m%d-%H%M%S).dump}"
mkdir -p "$(dirname "$out")"
url="$(libpq_url "$DATABASE_URL")"

echo "Respaldando $(safe_url "$DATABASE_URL")…"
tmp="$out.partial"
if ! pg_tool pg_dump --format=custom --no-owner --no-privileges "$url" >"$tmp"; then
  rm -f "$tmp"
  echo "Error: pg_dump falló; no se creó el respaldo." >&2
  exit 1
fi
mv "$tmp" "$out"
echo "Listo: $(cd "$(dirname "$out")" && pwd)/$(basename "$out") ($(wc -c <"$out" | tr -d ' ') bytes)"
