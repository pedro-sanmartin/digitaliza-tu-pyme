#!/usr/bin/env bash
# Cuenta las filas de cada tabla del esquema public, para comparar una base con su restauración.
#
# Uso:  DATABASE_URL='postgresql://…' ./database/count-rows.sh
set -euo pipefail
cd "$(dirname "$0")"
source ./_common.sh

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Error: falta DATABASE_URL." >&2
  exit 1
fi
require_docker

url="$(libpq_url "$DATABASE_URL")"
# query_to_xml cuenta cada tabla con su propio SELECT count(*), sin estimaciones.
pg_tool psql "$url" --tuples-only --no-align --field-separator=' ' --command="
  SELECT table_name,
         (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', table_name), false, true, '')))[1]::text::bigint
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  ORDER BY table_name;"
