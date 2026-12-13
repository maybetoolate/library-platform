# nginx edge image. The official entrypoint renders every *.template file in
# /etc/nginx/templates with envsubst before nginx starts, which lets us keep
# CORS, rate limits and upstream ports configurable per environment.
FROM nginx:1.30-alpine

# Patch base packages (e.g. busybox) to the latest Alpine revision and add
# openssl, which is only needed for local self-signed TLS.
RUN apk upgrade --no-cache && apk add --no-cache openssl

COPY nginx.conf /etc/nginx/nginx.conf
COPY entrypoint.sh /entrypoint.sh
COPY templates/ /etc/nginx/templates/

ENV CORS_ORIGIN_REGEX='^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$' \
    RATE_LIMIT_RATE=20r/s \
    RATE_LIMIT_BURST=40 \
    ROUTER_UPSTREAM=router:4000 \
    ROUTER_HEALTH_UPSTREAM=router:8088 \
    MAX_REQUEST_BODY=2m \
    TLS_ENABLED=false \
    TLS_ALLOW_SELF_SIGNED=false

EXPOSE 80 443
ENTRYPOINT ["/entrypoint.sh"]
