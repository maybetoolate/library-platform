# Operations runbook

This document covers the operational tasks that are deliberately outside the
application code: TLS, backups/restores, key rotation, monitoring, and incident
response.

## Deployment order

1. Provision the infrastructure and secrets (`.env` or your secret manager).
   Compose refuses to start when a required secret is missing.
2. Run `sh scripts/bootstrap-infra.sh` once (databases, roles, Garage layout,
   key, bucket). It is idempotent.
3. Run migrations as a deployment job (`RUN_MIGRATIONS=false` in the services):

   ```bash
   pnpm db:migrate:prod
   ```

4. Start the new images. The `supergraph` one-shot job composes the schema and
   `router` waits for it.
5. Verify `GET /readyz`, then `pnpm smoke`.
6. Roll back by re-deploying the previous image set; migrations in this project
   are additive, so the previous version keeps working.

## TLS

**Option A: TLS at the edge**

1. Put `tls.crt`/`tls.key` in `infra/nginx/certs/` (or set
   `TLS_CERTIFICATE`/`TLS_CERTIFICATE_KEY` to mounted paths).
2. Start with the TLS override:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.tls.yml \
     --profile full up -d
   ```

   Port 80 keeps `/healthz` for load balancers and redirects everything else to
   HTTPS. HSTS is emitted only when TLS is enabled.

For local experiments, `TLS_ALLOW_SELF_SIGNED=true` generates a 30-day
self-signed certificate. Never use that in production.

**Option B: Upstream termination**

Leave `TLS_ENABLED=false` and terminate TLS at your load balancer/CDN. Forward
`X-Forwarded-Proto`. Security headers (nosniff, frame denial, referrer policy,
permissions policy, CORP/COOP) are still emitted; HSTS must be added by the
upstream terminator.

## Backups and restores

`scripts/backup.sh` takes a `pg_dumpall` snapshot (roles + all service
databases) and archives the Garage data volume. Keep at least 14 daily copies
off-host.

```bash
sh scripts/backup.sh /srv/backups/library
```

Restore is destructive and drops/recreates databases:

```bash
docker compose --profile full stop catalog members circulation files notifications router nginx
RESTORE_CONFIRM=yes sh scripts/restore.sh /srv/backups/library/postgres-<stamp>.sql.gz
docker compose --profile full up -d
pnpm smoke
```

Test a restore into a scratch stack at least quarterly. A backup you have never
restored is only a hypothesis.

Garage objects are archived as a volume tarball for single-node deployments.
Restore one by stopping Garage and extracting the archive into the volume:

```bash
docker compose --profile full stop garage
VOLUME=$(docker volume ls --filter name=garagedata --format '{{.Name}}' | head -n 1)
docker run --rm -v "$VOLUME:/data" -v "$PWD/backups:/backup:ro" alpine:3.20 \
  sh -c 'rm -rf /data/* && tar -xzf /backup/garage-<stamp>.tar.gz -C /data'
docker compose --profile full start garage
```

For a multi-node Garage cluster use its replication plus bucket-level backups
(e.g. `rclone sync` to another S3 target).

## Key rotation

### User access tokens (EdDSA)

1. Generate a new key pair.
2. Add both keys to `JWT_PUBLIC_KEYS` (current + previous) and
   `JWT_PRIVATE_KEYS` (members only).
3. Set `JWT_SIGNING_KID` to the new key id and roll out members first, then the
   other services. New tokens carry the new `kid`; verification accepts both.
4. After at least one access-token lifetime (15 minutes by default; allow for
   clock skew), remove the previous key.

### Service tokens (HMAC)

1. Set `SERVICE_JWT_SECRETS=<new>,<old>` and roll out every service. The first
   entry signs; both verify.
2. After the service-token TTL (default 60s) plus margin, remove the old secret
   from the list and rotate `SERVICE_JWT_SECRET`.

### Operational secrets

Rotate database, Redis, RabbitMQ, Garage, and SMTP credentials by changing the
secret, restarting the affected service, and removing the old credential from
the infrastructure once no process uses it. Compose requires every secret, so a
missing value fails at config time rather than silently falling back.

## Monitoring

Start Prometheus with:

```bash
docker compose --profile full --profile observability up -d
```

It scrapes every subgraph at `:400x/metrics` and the router at `:9090/metrics`.
`infra/prometheus/alerts.yml` contains starter alerts for subgraph/gateway
downtime and elevated HTTP/GraphQL error rates. Point Alertmanager at your
pager and tune thresholds against real traffic.

Key signals:

- `/readyz` failing on the edge means the router has no valid supergraph.
- `library_http_request_duration_seconds_count{status=~"5.."}` by service.
- `library_graphql_operations_total{outcome="error"}` by service.
- Postgres/Redis/RabbitMQ/Garage disk and memory saturation.

Logs are structured JSON on stdout. Include `request_id` when correlating a
client report across nginx → router → subgraph.

## Incident checklist

1. Check `docker compose ps` and `GET /readyz`.
2. Inspect `docker compose logs --tail=200 nginx router <service>`.
3. Confirm the supergraph file exists and the router accepted it
   (`router` logs on boot).
4. Check dependency health: Postgres, Redis, RabbitMQ, Garage, ClamAV.
5. For upload failures, verify the bucket exists, the S3 key still has
   read/write/owner permissions, and clamd is reachable from `files`.
6. For login failures, check the Redis login-throttle keys
   (`auth:login:fail:*`) and whether the account is verified/active.
7. Roll back to the previous image set if the fault correlates with a deploy.

## Data protection

- `closeMyAccount` and `eraseAccount` anonymize PII (email, display name,
  password hash, phone, postal address, membership number) while retaining the
  account id for circulation history.
- Notification bodies contain member email/name; they are retained for
  `NOTIFICATION_RETENTION_DAYS` (default 90). Adjust to your policy.
- Database backups contain PII; encrypt the backup target at rest and restrict
  access.
