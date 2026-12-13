#!/bin/sh
# Render the router configuration template to stdout.
#
# Shared by the container entrypoint and CI (`router config validate`), so the
# validated file is byte-identical to the one the router actually loads.
set -eu

template="${1:-/dist/config/router.yaml}"

GRAPHQL_INTROSPECTION="${GRAPHQL_INTROSPECTION:-false}"
GRAPHQL_SANDBOX="${GRAPHQL_SANDBOX:-false}"
INCLUDE_SUBGRAPH_ERRORS="${INCLUDE_SUBGRAPH_ERRORS:-false}"
HTTP_MAX_REQUEST_BYTES="${HTTP_MAX_REQUEST_BYTES:-2000000}"
ROUTER_METRICS_LISTEN="${ROUTER_METRICS_LISTEN:-0.0.0.0:9090}"

for name in GRAPHQL_INTROSPECTION GRAPHQL_SANDBOX INCLUDE_SUBGRAPH_ERRORS; do
  eval "value=\$$name"
  case "$value" in
    true|false) ;;
    *)
      echo "$name must be 'true' or 'false' (got '$value')" >&2
      exit 1
      ;;
  esac
done

case "$HTTP_MAX_REQUEST_BYTES" in
  *[!0-9]*|'')
    echo "HTTP_MAX_REQUEST_BYTES must be a positive integer" >&2
    exit 1
    ;;
esac

sed \
  -e "s|__GRAPHQL_INTROSPECTION__|${GRAPHQL_INTROSPECTION}|g" \
  -e "s|__GRAPHQL_SANDBOX__|${GRAPHQL_SANDBOX}|g" \
  -e "s|__INCLUDE_SUBGRAPH_ERRORS__|${INCLUDE_SUBGRAPH_ERRORS}|g" \
  -e "s|__HTTP_MAX_REQUEST_BYTES__|${HTTP_MAX_REQUEST_BYTES}|g" \
  -e "s|__ROUTER_METRICS_LISTEN__|${ROUTER_METRICS_LISTEN}|g" \
  "$template"
