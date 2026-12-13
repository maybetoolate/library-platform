#!/bin/sh
# Hot backup of Postgres and Garage to a local directory.
#
#   sh scripts/backup.sh [output-dir]     # default: ./backups
#
# Postgres is dumped with `pg_dumpall`, which includes roles and per-service
# databases in one consistent snapshot. Garage's data volume is archived with a
# throwaway container. Keep the output off-host (object storage, another disk)
# and test restores regularly -- an unverified backup is not a backup.
#
# Environment:
#   COMPOSE            compose command (default: "docker compose")
#   BACKUP_RETENTION   number of daily archives to keep (default: 14)
set -eu

COMPOSE="${COMPOSE:-docker compose}"
OUT_DIR="${1:-./backups}"
RETENTION="${BACKUP_RETENTION:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"

echo "==> Dumping Postgres"
$COMPOSE exec -T postgres sh -c \
  'pg_dumpall -U "$POSTGRES_USER" --clean --if-exists' | gzip -9 > "$OUT_DIR/postgres-$STAMP.sql.gz"

echo "==> Archiving Garage data volume"
# Resolve the actual volume name (compose prefixes it with the project name).
VOLUME="$(docker volume ls --filter name=garagedata --format '{{.Name}}' | head -n 1)"
if [ -z "$VOLUME" ]; then
  echo "Could not resolve the Garage data volume; skipping object archive" >&2
else
  docker run --rm -v "$VOLUME:/data:ro" -v "$OUT_DIR:/backup" alpine:3.20 \
    tar -czf "/backup/garage-$STAMP.tar.gz" -C /data .
fi

echo "==> Pruning archives older than the last $RETENTION runs"
# Sort by name (timestamp) and delete everything except the newest N of each kind.
ls -1t "$OUT_DIR"/postgres-*.sql.gz 2>/dev/null | tail -n +$((RETENTION + 1)) | while read -r f; do rm -f "$f"; done
ls -1t "$OUT_DIR"/garage-*.tar.gz 2>/dev/null | tail -n +$((RETENTION + 1)) | while read -r f; do rm -f "$f"; done

echo "==> Backup complete: $OUT_DIR (stamp $STAMP)"
