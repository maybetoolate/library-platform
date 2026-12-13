# Apollo Router (Rust) image with the self-hosted configuration template.
# The composed supergraph SDL is supplied by the `supergraph` compose job and
# mounted at /dist/schema at runtime. The entrypoint renders the config with
# environment-specific hardening before starting.
FROM ghcr.io/apollographql/router:v2.19.2

# The upstream image ships Debian packages that regularly pick up security
# fixes. Patch them at build time; the image defaults to the unprivileged
# `router` user, so switch back afterwards.
USER root
RUN apt-get update \
 && apt-get upgrade -y --no-install-recommends \
 && rm -rf /var/lib/apt/lists/*
USER router

COPY router.yaml /dist/config/router.yaml
COPY --chmod=755 render-config.sh /dist/render-config.sh
COPY --chmod=755 entrypoint.sh /dist/entrypoint.sh

ENV ROUTER_METRICS_LISTEN=0.0.0.0:9090 \
    APOLLO_ROUTER_SUPERGRAPH_PATH=/dist/schema/supergraph.graphql \
    APOLLO_TELEMETRY_DISABLED=true \
    GRAPHQL_INTROSPECTION=false \
    GRAPHQL_SANDBOX=false \
    INCLUDE_SUBGRAPH_ERRORS=false \
    HTTP_MAX_REQUEST_BYTES=2000000

EXPOSE 4000 8088 9090

ENTRYPOINT ["/dist/entrypoint.sh"]
