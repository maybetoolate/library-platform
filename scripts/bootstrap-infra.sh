#!/bin/sh
# Prepare a fresh local Docker stack:
#   - wait for Postgres/Redis/RabbitMQ/Garage
#   - ensure one database per service exists
#   - assign the single Garage node to a layout
#   - import the development S3 key and create the bucket
#
# Idempotent: safe to re-run after `docker compose up`.
#
# Usage:
#   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis rabbitmq garage
#   sh scripts/bootstrap-infra.sh
#
# Values are read from the environment, falling back to `.env`.
set -eu

COMPOSE="${COMPOSE:-docker compose}"

# Reads a single value from .env without sourcing it (values may contain spaces
# and shell metacharacters, e.g. MAIL_FROM).
env_value() {
  if [ -f .env ]; then
    sed -n "s/^$1=//p" .env | tail -n 1
  fi
}

S3_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID:-$(env_value S3_ACCESS_KEY_ID)}"
S3_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-$(env_value S3_SECRET_ACCESS_KEY)}"
S3_BUCKET="${S3_BUCKET:-$(env_value S3_BUCKET)}"
S3_BUCKET="${S3_BUCKET:-library-assets}"

if [ -z "$S3_ACCESS_KEY_ID" ] || [ -z "$S3_SECRET_ACCESS_KEY" ]; then
  echo "S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set (see .env.example)" >&2
  exit 1
fi

echo "==> Starting infrastructure containers"
$COMPOSE up -d postgres redis rabbitmq garage

echo "==> Waiting for Postgres"
# A fresh volume is deceptive: the entrypoint starts a temporary server on the
# Unix socket to run init scripts, then shuts it down and starts the real one.
# `pg_isready` and socket connections therefore succeed during initialization
# and then fail mid-query. The temporary server sets `listen_addresses=''`, so
# requiring a TCP connection is a reliable "initialization is over" signal.
POSTGRES_READY=0
for _ in $(seq 1 90); do
  if $COMPOSE exec -T postgres sh -c \
    'psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT 1"' >/dev/null 2>&1; then
    POSTGRES_READY=1
    break
  fi
  sleep 1
done
if [ "$POSTGRES_READY" != "1" ]; then
  echo "Postgres did not become ready. Check 'docker compose logs postgres'." >&2
  exit 1
fi

# `infra/postgres/init.sh` provisions roles and databases on first boot. This
# loop is a safety net for volumes created before that script existed.
for db in library_catalog library_members library_circulation library_files library_notifications; do
  owner="$db"
  exists="$($COMPOSE exec -T postgres sh -c \
    "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -tAc \"SELECT 1 FROM pg_database WHERE datname = '$db'\"")"
  if [ "$exists" != "1" ]; then
    echo "==> Creating database $db"
    $COMPOSE exec -T postgres sh -c "createdb -U \"\$POSTGRES_USER\" -O $owner $db"
  fi
  # Apply least-privilege connection grants to pre-existing volumes too.
  $COMPOSE exec -T postgres sh -c \
    "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -v ON_ERROR_STOP=1 \
       -c \"REVOKE CONNECT, TEMP ON DATABASE $db FROM PUBLIC\" \
       -c \"GRANT CONNECT ON DATABASE $db TO $owner\"" >/dev/null
done

echo "==> Waiting for Garage RPC"
for _ in $(seq 1 60); do
  if $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml status >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

GARAGE_STATUS="$($COMPOSE exec -T garage /garage -c /etc/garage/garage.toml status)"
NODE_ID="$(printf '%s\n' "$GARAGE_STATUS" | grep -Eo '^[0-9a-f]{16}' | head -n 1 || true)"
if [ -z "$NODE_ID" ]; then
  echo "Could not determine the Garage node id. Check 'docker compose logs garage'." >&2
  exit 1
fi
echo "==> Garage node $NODE_ID"

if ! $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml layout show | grep -q "$NODE_ID"; then
  echo "==> Assigning Garage layout"
  $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml layout assign -z dc1 -c 1G "$NODE_ID"
  $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml layout apply --version 1
fi

if ! $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml key list | grep -q "$S3_ACCESS_KEY_ID"; then
  echo "==> Importing S3 access key"
  $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml key import -n library-app --yes \
    "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY"
fi

if ! $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml bucket list | grep -q "$S3_BUCKET"; then
  echo "==> Creating bucket $S3_BUCKET"
  $COMPOSE exec -T garage /garage -c /etc/garage/garage.toml bucket create "$S3_BUCKET"
fi

$COMPOSE exec -T garage /garage -c /etc/garage/garage.toml bucket allow --read --write --owner \
  "$S3_BUCKET" --key "$S3_ACCESS_KEY_ID"

echo "==> Infrastructure ready"
