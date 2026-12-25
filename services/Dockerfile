# Multi-stage build shared by every subgraph.
#
# 1. Install the workspace once (pnpm content-addressable store is shared).
# 2. Build the selected service with tsup; workspace packages are bundled.
# 3. `pnpm deploy` produces a production-only tree containing dist, drizzle
#    migrations and third-party node_modules, which is what the runtime copies.
#
# Build with:
#   docker build -f services/Dockerfile --build-arg SERVICE=catalog .
FROM node:22-alpine AS build

RUN corepack enable && corepack prepare pnpm@12.18.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY build ./build
COPY packages ./packages
COPY services ./services

RUN pnpm install --frozen-lockfile

ARG SERVICE
RUN test -n "$SERVICE"
RUN pnpm --filter "@library/${SERVICE}" build \
 && pnpm --filter "@library/${SERVICE}" deploy --prod --legacy /out

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app

# The runtime only executes `node dist/index.js`; package managers are build
# tools. Removing the bundled npm/corepack/yarn trees keeps their dependencies
# (and their CVEs) out of the shipped image and reduces its size.
#
# Patch Alpine base packages (e.g. busybox) to the latest security revision.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules \
      /usr/local/bin/npm /usr/local/bin/npx \
      /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /out/ ./

USER app
CMD ["node", "dist/index.js"]
