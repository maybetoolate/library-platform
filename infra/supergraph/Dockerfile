# Build the supergraph composer as a tiny, dependency-complete image. Compose
# runs it once after all subgraphs are healthy; the resulting SDL is mounted
# into Apollo Router.
FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json ./
# `npm ci` honours the lockfile, so composer builds are reproducible.
RUN npm ci --omit=dev --no-audit --no-fund
COPY compose.mjs ./compose.mjs

ENTRYPOINT ["node", "compose.mjs"]
