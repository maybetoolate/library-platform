# Library Platform

A production-style, federated backend for a lending library. The public API is
GraphQL, served by **Apollo Router (Rust)** behind an **nginx** edge. Each
bounded context is an independent Node.js service with its own PostgreSQL
database, Redis cache/queues, and RabbitMQ event stream.

```
client
  │  HTTPS / GraphQL / CORS / rate limits
  ▼
nginx (edge)  ──►  Apollo Router (federation query planner)
                     │
     ┌───────────────┼───────────────┬───────────────┬────────────────┐
     ▼               ▼               ▼               ▼                ▼
  catalog          members       circulation        files        notifications
  :4001            :4002          :4003              :4004         :4005
     │               │               │               │                │
  PostgreSQL       PostgreSQL     PostgreSQL      PostgreSQL       PostgreSQL
  Redis            Redis/Rabbit   Redis/Rabbit    Redis/Rabbit     Redis/Rabbit
                                                   Garage S3
```

The router never introspects subgraphs at request time. A one-shot compose job
fetches each subgraph's `_service { sdl }` and writes a supergraph SDL using
`@apollo/composition`; the router loads that file. This keeps self-hosted
federation free of Rover/GraphOS dependencies.

## Services

| Service         | Responsibility                                      | Federation entities                                      |
| --------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `catalog`       | Books, authors, publishers, genres, search          | `Book`, `Author`, `Publisher`, `Genre`                   |
| `members`       | Accounts, members, authentication, profiles, limits | `Account`, `Member`                                      |
| `circulation`   | Copies, loans, holds, fines, circulation policy     | `Copy`, `Loan`, `Hold`, `Fine`; extends `Book`, `Member` |
| `files`         | Two-phase presigned uploads, downloads, GC          | `FileAsset`; extends `Book`, `Member`                    |
| `notifications` | Notification inbox, preferences, email delivery     | `Notification`; extends `Member`                         |

Cross-service reads use federation (`Book.copies`, `Member.loans`,
`Loan.book`, ...). Writes stay inside the owning subgraph. Domain events are
published to the RabbitMQ topic exchange `library.events`; BullMQ handles
retryable/background work (hold expiry, overdue scans, delivery, upload GC).

## Quick start (Docker)

Requirements: Docker 24+ with Compose v2, and about 4 GB free for images.

```bash
cp .env.example .env          # edit secrets before any shared deployment
sh scripts/bootstrap-infra.sh # starts infra, creates databases and the Garage bucket
docker compose -f docker-compose.yml -f docker-compose.dev.yml \
  --profile full up -d --build
```

`infra/postgres/init.sh` creates one login role and database per service on
first boot; the bootstrap script is an idempotent safety net and finishes the
Garage setup (layout, access key, bucket). Running it first matters: the files
service only becomes ready once its bucket exists, and the federation edge
waits for every subgraph to be ready.

The development override publishes Postgres, Redis, RabbitMQ, and Garage on
loopback. Garage must be reachable by the browser because uploads use presigned
URLs that point at `S3_PUBLIC_ENDPOINT`; in a real deployment point that at a
public bucket endpoint instead of publishing the container port.

The first start also runs Drizzle migrations. The API is then available at:

- GraphQL / Apollo Sandbox: <http://localhost:8080/graphql> (set `EDGE_PORT` if
  8080 is taken)
- Edge liveness: `GET /healthz`
- End-to-end readiness: `GET /readyz` (edge → router → schema)

Development administrator (bootstrapped because `.env.example` sets
`ALLOW_ADMIN_BOOTSTRAP=true`):

```
admin@library.local / ChangeMe_Admin123
```

Useful commands:

```bash
docker compose --profile full ps
docker compose --profile full logs -f router nginx
docker compose --profile full down
docker compose --profile full down -v   # also deletes data volumes
pnpm seed                               # optional idempotent demo catalog and copies

# after changing any subgraph schema
docker compose --profile full run --rm supergraph
docker compose restart router
```

Only nginx publishes a port in the base file: subgraphs, router, databases, and
Garage stay on the private `backend` network. A production-like run therefore
needs `S3_PUBLIC_ENDPOINT` to point at a bucket endpoint clients can reach.
For local tooling (and browser uploads from the development override), start
with both files as shown above.

## Application stack

- **Node.js 22**, TypeScript, ESM, pnpm workspaces.
- **Apollo Server 6** subgraphs built with `@apollo/subgraph`, served through
  `@as-integrations/express5` on **Express 5**.
- **Apollo Router 2.19** (Rust) for federation query planning and execution.
- **nginx 1.30** for HTTPS (optional in-container TLS or upstream termination),
  security headers, CORS, request ids, body limits, and per-IP rate limiting.
- **ClamAV** scanning of direct-to-storage uploads before they become `ready`.
- **Prometheus** metrics from every subgraph and the router (`observability`
  profile).
- **Drizzle ORM** with generated SQL migrations.
- **PostgreSQL 17**, **Redis 7**, **RabbitMQ 3.13**, **BullMQ**, and
  **Garage 2.6** (S3-compatible object storage).
- Structured JSON logs (`pino`), Zod configuration validation, scrypt password
  hashing, EdDSA (Ed25519) access tokens with `kid` rotation, opaque hashed
  refresh and email-verification tokens, per-account login throttling, GraphQL
  depth/alias/root-field limits, and per-service role guards.

## Repository layout

```
infra/
  garage/          single-node Garage config template + renderer sidecar
  nginx/           edge Dockerfile, nginx.conf, HTTP/TLS templates
  postgres/        per-service role/database bootstrap
  prometheus/      scrape configuration + starter alert rules
  router/          Apollo Router Dockerfile, config template + renderer
  supergraph/      supergraph composer (Node + @apollo/composition)
packages/
  core/            config, logging, errors, auth, GraphQL server, health, Redis
  db/              Drizzle client, migration helpers, keyset pagination SQL
  messaging/       typed domain events, RabbitMQ bus, BullMQ factories
  storage/         Garage/S3 client and presigned URL helpers
services/
  catalog/ members/ circulation/ files/ notifications/
  Dockerfile       shared multi-stage build (select with --build-arg SERVICE=...)
scripts/           bootstrap, backup/restore, end-to-end smoke test, schema export
docker-compose.yml       full stack + edge
docker-compose.dev.yml   loopback-only infrastructure ports for local tooling
docker-compose.tls.yml   HTTPS listener for the edge
docs/
  api/             frontend API guide + generated GraphQL schema
  operations.md    deployment and operations runbook
```

Frontend developers should start with [docs/api/README.md](docs/api/README.md).
The committed [schema.graphql](docs/api/schema.graphql) is generated from the
running gateway with `pnpm docs:schema` and is the contract for code generation;
CI verifies it is current. Run `pnpm codegen` after changing that schema to
refresh the typed resolver signatures in `services/*/src/generated/`. Each
subgraph also has a small `codegen-federation.graphql` overlay that re-declares
the `@key` entities it owns or extends, because federation internals are removed
from the public schema; add a type there when a subgraph exposes a new resolvable
entity.

Each service owns its `drizzle/` migrations and `src/` module structure
(`domain`, `repository`, `service`, `graphql`, `jobs`).

## Local development (without Docker for the services)

Infrastructure can run in Docker while subgraphs run on the host. Start it with
the development override so the ports are reachable from the host, then let the
same file set drive the bootstrap script:

```bash
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.dev.yml" \
  sh scripts/bootstrap-infra.sh
pnpm install
pnpm dev                      # starts every subgraph with tsx watch
pnpm compose:supergraph       # writes infra/router/supergraph.graphql
pnpm codegen                  # refreshes typed resolvers from docs/api/schema.graphql
```

Point the subgraph environment at the published infrastructure ports (the
defaults in `.env.example`). Set `CLAMAV_HOST` to a reachable clamd endpoint if
you want scanning outside Docker. For the federation edge, either run the full
Docker stack or run Apollo Router locally with the composed SDL. Render the
config template first so the router receives the same hardened configuration:

```bash
GRAPHQL_INTROSPECTION=true GRAPHQL_SANDBOX=true INCLUDE_SUBGRAPH_ERRORS=true \
  sh infra/router/render-config.sh infra/router/router.yaml > /tmp/router.yaml
docker run --rm --network=host \
  -v "/tmp/router.yaml:/tmp/router.yaml:ro" \
  -v "$PWD/infra/router/supergraph.graphql:/dist/schema/supergraph.graphql:ro" \
  ghcr.io/apollographql/router:v2.19.2 \
  --config /tmp/router.yaml
```

## Configuration

All configuration is validated at boot. Start from `.env.example`; key groups:

- `JWT_PUBLIC_KEY`, `JWT_PRIVATE_KEY`, `JWT_ISSUER`, `JWT_AUDIENCE` — user
  access tokens are signed EdDSA. Only `members` receives the private key;
  every other service verifies with the public key (see `.env.example` for
  commands that generate a fresh pair).
- `SERVICE_JWT_SECRET`, `SERVICE_JWT_AUDIENCE` — separate HMAC credential for
  internal service-to-service calls. It can only mint the `SERVICE` role.
- `*_DATABASE_URL`, `REDIS_URL`, `RABBITMQ_URL` — persistence and messaging.
  Each service connects with its own database role; Redis requires a password.
- `S3_*` — Garage credentials, bucket, and public endpoint used in presigned
  URLs. Browser uploads go directly to Garage, not through the API.
- `GARAGE_RPC_SECRET`, `GARAGE_ADMIN_TOKEN`, `GARAGE_METRICS_TOKEN` — rendered
  into the Garage config at container start; no secrets live in the repo.
- `JWT_PUBLIC_KEYS`, `JWT_PRIVATE_KEYS`, `JWT_SIGNING_KID` — optional key
  rotation. Keep the previous public key during the overlap window; new tokens
  carry the active `kid`.
- `SERVICE_JWT_SECRETS` — optional comma-separated service secrets (newest
  first) accepted during rotation.
- `LOGIN_MAX_FAILURES`, `LOGIN_WINDOW_SECONDS`, `PUBLIC_APP_URL`,
  `EMAIL_VERIFICATION_TTL_HOURS` — per-account lockout and email verification.
- `TURNSTILE_SECRET` — optional Cloudflare Turnstile verification for
  self-registration. Recommended in production.
- `CLAMAV_HOST`, `CLAMAV_PORT`, `CLAMAV_TIMEOUT_MS` — upload scanning. The
  files service refuses to start in production without a scanner.
- `EDGE_PORT`, `CORS_ORIGIN_REGEX`, `RATE_LIMIT_RATE`, `RATE_LIMIT_BURST`,
  `TLS_ENABLED`, `EDGE_TLS_PORT`, `TLS_CERTIFICATE*` — nginx edge behavior.
- `GRAPHQL_MAX_DEPTH`, `GRAPHQL_MAX_ALIASES`, `GRAPHQL_MAX_ROOT_FIELDS` —
  per-subgraph operation-shape limits.
- `GRAPHQL_INTROSPECTION`, `GRAPHQL_SANDBOX`, `INCLUDE_SUBGRAPH_ERRORS`,
  `HTTP_MAX_REQUEST_BYTES` — router hardening, rendered at container start.
- `CATALOG_URL`, `MEMBERS_URL`, ... — subgraph endpoints used by the composer.

Production notes:

- Set `NODE_ENV=production` (`.env.example` ships `development` so local stacks
  start without secret rotation) and generate fresh JWT key material and
  service secret. Services refuse to start with the development values while
  `NODE_ENV=production`.
- Replace every development password and Garage token. Compose requires them
  (`${VAR:?}`), so a missing secret fails fast instead of falling back.
- Set `GRAPHQL_INTROSPECTION=false`, `GRAPHQL_SANDBOX=false` and
  `INCLUDE_SUBGRAPH_ERRORS=false`, and leave `ALLOW_ADMIN_BOOTSTRAP=false`
  after the first administrator is provisioned.
- Run migrations as a deployment job instead of at boot: set
  `RUN_MIGRATIONS=false` and execute `pnpm db:migrate:prod` (or
  `node dist/migrate.js` in the service image) before rolling out the new
  version.
- Serve TLS from the edge (`docker-compose.tls.yml` with a real certificate) or
  terminate it at an upstream load balancer, and keep the router on the private
  network. Security headers and HSTS (TLS mode) are emitted by nginx.
- Run ClamAV (or a managed scanning service) and set `CLAMAV_HOST`; uploads fail
  closed while the scanner is unavailable.
- Back up Postgres and Garage with `scripts/backup.sh` on a schedule, copy the
  archives off-host, and rehearse `scripts/restore.sh`. See
  `docs/operations.md`.
- Scrape `/metrics` with Prometheus (`--profile observability`) and wire the
  starter alerts in `infra/prometheus/alerts.yml` into your pager.
- Use a multi-node Garage cluster and multi-replica Postgres/Redis/RabbitMQ for
  durability; the compose file is a single-node development topology.
- Pin container images by digest (Renovate is configured to do this) and deploy
  images that passed the CI vulnerability scan and SBOM step.

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
docker compose --profile full config >/dev/null
pnpm smoke              # follows EDGE_PORT from .env (or set EDGE_URL)
```

CI runs the same checks plus a production dependency audit, Redis-backed token
tests, Docker image builds, Trivy scanning, SBOM generation, compose/router
validation, and a full-stack smoke test (including registration, unverified
borrowing refusal, and GDPR erasure).

Backups:

```bash
sh scripts/backup.sh ./backups
RESTORE_CONFIRM=yes sh scripts/restore.sh ./backups/postgres-<stamp>.sql.gz
```
