#!/bin/sh
# Render the Garage configuration from environment variables.
#
# Garage's official image is a single static binary without a shell, so this
# runs in a tiny Alpine sidecar that shares a config volume with it. No secret
# is committed to the repository; the rendered file lives in the volume.
set -eu

: "${GARAGE_RPC_SECRET:?GARAGE_RPC_SECRET is required}"
: "${GARAGE_ADMIN_TOKEN:?GARAGE_ADMIN_TOKEN is required}"
: "${GARAGE_METRICS_TOKEN:?GARAGE_METRICS_TOKEN is required}"

sed \
  -e "s|__GARAGE_RPC_SECRET__|${GARAGE_RPC_SECRET}|g" \
  -e "s|__GARAGE_ADMIN_TOKEN__|${GARAGE_ADMIN_TOKEN}|g" \
  -e "s|__GARAGE_METRICS_TOKEN__|${GARAGE_METRICS_TOKEN}|g" \
  /template.toml > /etc/garage/garage.toml
