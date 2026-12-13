#!/bin/sh
# Restore a Postgres dump produced by scripts/backup.sh.
#
#   RESTORE_CONFIRM=yes sh scripts/restore.sh backups/postgres-20260101T000000Z.sql.gz
#
# DESTRUCTIVE: the dump was taken with --clean --if-exists, so it drops and
# recreates the library databases and roles. Stop application containers first:
#   docker compose --profile full stop catalog members circulation files notifications router nginx
set -eu

DUMP="${1:?usage: RESTORE_CONFIRM=yes sh scripts/restore.sh <dump.sql.gz>}"

if [ "${RESTORE_CONFIRM:-no}" != "yes" ]; then
  echo "Refusing to restore without RESTORE_CONFIRM=yes" >&2
  exit 1
fi

echo "==> Restoring $DUMP into the running postgres container"
gunzip -c "$DUMP" | ${COMPOSE:-docker compose} exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1'

echo "==> Restore complete. Restart the application services and run the smoke test."
