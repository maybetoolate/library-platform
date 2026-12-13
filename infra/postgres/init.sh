#!/bin/sh
# Provision the database topology on first boot.
#
# Each bounded context gets its own login role that owns its database, so a
# compromised service cannot read another service's tables. The superuser
# (`POSTGRES_USER`) is only used for this provisioning step and for
# administrative tasks; services connect with their own credentials.
#
# Idempotent: the Postgres entrypoint only runs this on an empty data volume,
# but every statement is guarded so re-running it manually is safe.
set -eu

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${CATALOG_DB_PASSWORD:?CATALOG_DB_PASSWORD is required}"
: "${MEMBERS_DB_PASSWORD:?MEMBERS_DB_PASSWORD is required}"
: "${CIRCULATION_DB_PASSWORD:?CIRCULATION_DB_PASSWORD is required}"
: "${FILES_DB_PASSWORD:?FILES_DB_PASSWORD is required}"
: "${NOTIFICATIONS_DB_PASSWORD:?NOTIFICATIONS_DB_PASSWORD is required}"

# usage: provision_role <role> <password>
provision_role() {
  role="$1"
  password="$2"

  exists="$(psql -tAc "SELECT 1 FROM pg_roles WHERE rolname = '$role'" \
    --username "$POSTGRES_USER" --dbname "$POSTGRES_DB")"

  if [ "$exists" = "1" ]; then
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
      -v pw="$password" <<EOSQL
ALTER ROLE $role WITH LOGIN PASSWORD :'pw';
EOSQL
  else
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
      -v pw="$password" <<EOSQL
CREATE ROLE $role LOGIN PASSWORD :'pw';
EOSQL
  fi
}

provision_role library_catalog "$CATALOG_DB_PASSWORD"
provision_role library_members "$MEMBERS_DB_PASSWORD"
provision_role library_circulation "$CIRCULATION_DB_PASSWORD"
provision_role library_files "$FILES_DB_PASSWORD"
provision_role library_notifications "$NOTIFICATIONS_DB_PASSWORD"

# CREATE DATABASE cannot run inside a transaction, so databases are created
# separately with an owner per service.
for spec in \
  "library_catalog:library_catalog" \
  "library_members:library_members" \
  "library_circulation:library_circulation" \
  "library_files:library_files" \
  "library_notifications:library_notifications"
do
  db="${spec%%:*}"
  owner="${spec##*:}"
  exists="$(psql -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'" \
    --username "$POSTGRES_USER" --dbname "$POSTGRES_DB")"
  if [ "$exists" != "1" ]; then
    createdb --username "$POSTGRES_USER" --owner "$owner" "$db"
    echo "created database $db owned by $owner"
  fi

  # PostgreSQL grants CONNECT to PUBLIC by default, which would let every
  # service role reach every other service's database. Keep only the owner (and
  # the superuser) able to connect.
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -c "REVOKE CONNECT, TEMP ON DATABASE $db FROM PUBLIC" \
    -c "GRANT CONNECT ON DATABASE $db TO $owner" >/dev/null
done
