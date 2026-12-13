#!/bin/sh
# Render the edge configuration, optionally enabling TLS, then run nginx.
#
# TLS_ENABLED=true serves HTTPS on 443 using the certificate at
# TLS_CERTIFICATE/TLS_CERTIFICATE_KEY. For local testing, a self-signed
# certificate is generated when the files are absent; production deployments
# must mount a real certificate (or terminate TLS upstream and leave TLS off).
set -eu

mkdir -p /etc/nginx/snippets /etc/nginx/conf.d /etc/nginx/certs

cat > /etc/nginx/snippets/security-headers.conf <<'HEADERS'
add_header X-Content-Type-Options nosniff always;
add_header X-Frame-Options DENY always;
add_header Referrer-Policy no-referrer always;
add_header Cross-Origin-Opener-Policy same-origin always;
add_header Cross-Origin-Resource-Policy same-origin always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
# Correlates a client-visible id with service logs; the same id is forwarded
# upstream and echoed by the subgraphs in their error payloads/logs.
add_header X-Request-Id $request_id always;
HEADERS

envsubst '${CORS_ORIGIN_REGEX} ${RATE_LIMIT_RATE} ${RATE_LIMIT_BURST} ${ROUTER_UPSTREAM} ${ROUTER_HEALTH_UPSTREAM} ${MAX_REQUEST_BODY}' \
  < /etc/nginx/templates/locations.conf.template > /etc/nginx/snippets/locations.conf

if [ "${TLS_ENABLED:-false}" = "true" ]; then
  TLS_CERTIFICATE="${TLS_CERTIFICATE:-/etc/nginx/certs/tls.crt}"
  TLS_CERTIFICATE_KEY="${TLS_CERTIFICATE_KEY:-/etc/nginx/certs/tls.key}"
  export TLS_CERTIFICATE TLS_CERTIFICATE_KEY

  if [ ! -f "$TLS_CERTIFICATE" ] || [ ! -f "$TLS_CERTIFICATE_KEY" ]; then
    if [ "${TLS_ALLOW_SELF_SIGNED:-false}" = "true" ]; then
      echo "TLS certificate missing; generating a self-signed certificate for local use" >&2
      openssl req -x509 -nodes -newkey rsa:2048 -days 30 \
        -keyout "$TLS_CERTIFICATE_KEY" -out "$TLS_CERTIFICATE" \
        -subj "/CN=localhost" >/dev/null 2>&1
    else
      echo "TLS_ENABLED=true but $TLS_CERTIFICATE / $TLS_CERTIFICATE_KEY is missing" >&2
      exit 1
    fi
  fi

  echo 'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;' \
    >> /etc/nginx/snippets/security-headers.conf

  template=/etc/nginx/templates/https.conf.template
else
  template=/etc/nginx/templates/http.conf.template
fi

envsubst '${CORS_ORIGIN_REGEX} ${RATE_LIMIT_RATE} ${RATE_LIMIT_BURST} ${ROUTER_UPSTREAM} ${ROUTER_HEALTH_UPSTREAM} ${MAX_REQUEST_BODY} ${TLS_CERTIFICATE} ${TLS_CERTIFICATE_KEY}' \
  < "$template" > /etc/nginx/conf.d/default.conf

exec nginx -g 'daemon off;'
