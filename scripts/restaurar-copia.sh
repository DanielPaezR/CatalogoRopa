#!/bin/sh
# Restaura una copia de seguridad cifrada en una base de datos.
#
#   DATABASE_URL="postgresql://…" sh scripts/restaurar-copia.sh copia-FRESH1991-2026-12-20.dump.gpg
#
# Pide la clave de las copias (CLAVE_COPIAS). ATENCIÓN: reemplaza el contenido actual de esa base.
# Necesita gpg y Docker (o pg_restore 17 instalado).
set -eu

ARCHIVO="${1:-}"
if [ -z "$ARCHIVO" ] || [ ! -f "$ARCHIVO" ]; then
  echo "Uso: DATABASE_URL=\"postgresql://…\" sh scripts/restaurar-copia.sh <copia.dump.gpg>" >&2
  exit 1
fi
if [ -z "${DATABASE_URL:-}" ]; then
  echo "Falta DATABASE_URL (la dirección PÚBLICA de la base de datos en Railway)." >&2
  exit 1
fi

DESTINO=$(echo "$DATABASE_URL" | sed -E 's#^[a-z]+://[^@]*@##; s#[/?].*$##')
printf "Se va a REEMPLAZAR el contenido de la base en %s. Escribe RESTAURAR para seguir: " "$DESTINO"
read -r OK
[ "$OK" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }

TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT
gpg --decrypt -o "$TMP" "$ARCHIVO"

if command -v pg_restore >/dev/null 2>&1 && pg_restore --version | grep -qE ' (1[7-9]|[2-9][0-9])\.'; then
  pg_restore --clean --if-exists --no-owner --no-acl -d "$DATABASE_URL" "$TMP"
else
  docker run --rm -i -e DATABASE_URL postgres:17-alpine \
    sh -c 'pg_restore --clean --if-exists --no-owner --no-acl -d "$DATABASE_URL"' < "$TMP"
fi
echo "✔ Copia restaurada en $DESTINO"
