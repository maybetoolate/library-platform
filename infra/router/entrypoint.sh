#!/bin/sh
# Render the environment-specific router config, then exec the router.
#
# Rendering at start keeps secrets and environment switches out of the image
# and lets one image serve development and production.
set -eu

sh /dist/render-config.sh /dist/config/router.yaml > /tmp/router.yaml

exec /dist/router --config /tmp/router.yaml
