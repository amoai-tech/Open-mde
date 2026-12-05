# MDE OpenBot — Deployment and recovery

[Architecture](ARCHITECTURE.md) · [Testing](TESTING.md) · [Troubleshooting](TROUBLESHOOTING.md)

## 1. Railway: verified reference versus new services

Read-only Railway inspection on November 28, 2026: project `mde-openbot-dev`, environment `development`, at that inspection contained only `openbot-fintech`. Its latest deployment status is SUCCESS; no staged changes. This is not the new MDE image.

Locate the reference by project, environment and service name in the authorized Railway workspace. Keep operational URLs and identifiers in the linked Linear task or private runbook.

| Setting | Existing reference (observed) | Recommendation for separate MDE service |
| --- | --- | --- |
| Source | Official ghcr.io/copilotkit/openbot image pinned by digest | Build MDE Dockerfile from accepted source; record exact commit and digest |
| Port | 3001 | 3001, align Railway PORT and SERVER_PORT if set |
| Health | /health, 600-second timeout | Retain liveness; verify actual authenticated readiness separately |
| Storage | openbot-fintech-data, 500 MB, /var/lib/postgresql | Separate Railway-managed native PostgreSQL with dedicated credentials; embedded volume only for disposable local QA |
| Region / replicas | US East (iad), one replica | Start with one replica; choose region based on measured latency and data locality |
| Restart | Max three retries configured | Preserve bounded recovery; alert on recurring failure |
| Identity | Existing Google OAuth and deployment variables present | Separate stable MDE identity and supported auth; SAN-1760 proves native actor mapping; SAN-1719 proves login |
| Backup | Not verified in this inspection | Inspect actual backup schedule/restore; configure new service backups before migration |
| Mastra | No separate service | Private service, no public domain |
| Business data | Not verified by reference health | Fresh business Supabase, accessed by authorized tool service |

Variable names, not values, were inspected. No Railway settings, credentials or volumes were changed. Do not overwrite the working reference or copy its entire environment into MDE.

## 2. Recommended Railway architecture

```mermaid
flowchart LR
    U["Authorized QA browser"] --> W["New MDE OpenBot HTTPS"]
    W --> V["Dedicated Railway PostgreSQL"]
    W -. Optional artifacts .-> AR["Private versioned artifact bucket"]
    W --> I["Separate Intelligence project"]
    W --> M["Private Mastra service"]
    M --> S["Fresh business Supabase"]
    M --> P["Authorized providers"]
    F["Fintech reference"] --> FV["Existing Fintech volume"]
```

### New MDE service checklist

- [ ] Create a distinct service in the development environment. Connect the Open-mde repository at repository root (the Dockerfile needs root workspace files). Set `RAILWAY_DOCKERFILE_PATH=examples/mde/Dockerfile`; alternatively use a separately published immutable MDE image. The Fintech image source does not build MDE.
- [ ] Provision separate Railway PostgreSQL per SAN-1758; supply its direct persistent `DATABASE_URL`, set `EMBEDDED_POSTGRES=off`, verify supported extensions, connections, native startup migrations and backups. Never point native migrations at either business Supabase. Embedded volume instructions below are local QA only.
- [ ] Set `TENANT_PACKAGE_DIR=../examples/mde`, stable unique `DEPLOYMENT_ID`, fresh private `KEY_ENCRYPTION_KEY`, authorized Intelligence URLs/project key and supported model credential. Use 1Password/Railway secret management; no values in PRs.
- [ ] Configure supported authenticated access with exact HTTPS origins, callback URLs and admin scope. Do not expose single-user QA mode publicly. Before consumer auth is proven, restrict access to authorized synthetic QA; do not weaken authentication.
- [ ] Use `/health` for deployment liveness. Check actual API, seed, model and dependency readiness separately; configure continuous monitoring because Railway's deployment check is not ongoing monitoring.
- [ ] Add private Mastra only once the pinned harness is ready. Use its actual Railway private DNS name and listening port, verify bind address and network connectivity. Verify service token and per-run actor authorization independently. No public Mastra domain.
- [ ] Preserve shared-computer privacy: no unrelated customer computer access until real isolation passes.
- [ ] Verify exact commit/image digest, authenticated smoke, restart and backups. Do not promote or delete the source until restore proof.

A single-replica Railway service may have brief redeploy downtime; plan maintenance accordingly. Verify database connection and concurrent worker behavior before adding replicas. Record storage usage and available capacity before selecting size. The existing 500 MB is a measurement of provisioned capacity, not a recommended minimum or current usage.

## 3. Local development

Use Docker and pinned Bun 1.4.3. Build from root:

```sh
docker build -f examples/mde/Dockerfile -t mde-openbot:dev .
```

Merged PR #4 supplies `examples/mde/.env.example`. Use the documented standalone synthetic QA command below until the accepted native-storage setup provides a Compose equivalent. Do not depend on superseded PR #3 or create a second startup engine. Use `DEPLOYMENT_ID` as the stable identity and do not print rendered configuration or secrets.

For isolated loopback QA, prepare ignored private `.env.mde.local` with the tenant, local install token, 32-byte base64 encryption key, unique stable deployment identity, authorized isolated Intelligence settings and model key. Set OPENBOT_APP_URL and TRUSTED_ORIGINS to http://127.0.0.1:13312. Generate a fresh key/identity only for an empty new volume; reuse the original key/identity for an existing volume. Keep the secret file outside build inputs and restrict its permissions. Never copy live Fintech credentials wholesale.

Check name, network, volume and port are unused before first start. Prefer the project-specific Compose network once available. A standalone equivalent uses a dedicated bridge with no untrusted peers; loopback publishing does not block other containers on the same network. Docker and host administrators remain trusted.

```sh
docker network create mde-docs-qa-net
docker run -d --name mde-docs-qa --network mde-docs-qa-net \
  --env-file .env.mde.local \
  -e TENANT_PACKAGE_DIR=../examples/mde \
  -e EMBEDDED_POSTGRES=on -e DATABASE_URL= \
  -e OPENBOT_EDITION=team -e OPENBOT_SINGLE_USER=true \
  -p 127.0.0.1:13312:3001 \
  -v mde-docs-qa-data:/var/lib/postgresql \
  mde-openbot:dev
docker ps --filter name=mde-docs-qa
curl --fail --silent --show-error --retry 30 --retry-connrefused \
  --retry-max-time 120 --max-time 5 http://127.0.0.1:13312/health
```

Local synthetic QA only. Stop and inspect sanitized logs if readiness times out. Team single-user mode has a fixed administrator, not a sign-in boundary. Container startup requires an install token; the pinned [authentication documentation](../configuration.md#authentication) describes personal-edition request enforcement separately. Use the `X-OpenBot-Install-Token` header for scripted checks; do not put reusable tokens in URLs. Test correct, missing and invalid token against a protected route on the pinned image and test reachability from an unrelated Docker network. Record observed status codes; do not infer enforcement from startup or health. If token denial is not proven, treat this as unauthenticated isolated QA only, and use a supported identity provider for authenticated or shared QA. Verify one Ask MDE, ten skills and a synthetic chat. Restart only this container, retaining its dedicated volume. Do not expose the QA template to the public internet.

## 4. Candidate upgrade and optional Artifacts

Current Dockerfile: v1.2.2. Target: v1.2.7 via PR #18 (not this docs PR). Read the [v1.2.7 release policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) and all intervening [release notes](https://github.com/CopilotKit/OpenBot/releases). Direct upgrade is supported from v1.2.2; native migration endpoint moves from 0193_ai_connections_privatemode to 0206_artifacts_collab (4 + 6 + 3 migrations in v1.2.3–v1.2.5; none in v1.2.6/7). Policy says rollbackCompatible=false and recovery=restore-backup. Rehearse against an isolated copy, verify backups, align frontend source and backend digest, validate client compatibility and never assume zero downtime on Railway. Review v1.2.4 request budgets and deprecated routes before changing callers. Follow upstream audit-secret cleanup guidance with authorized backups and sanitized logs.

Artifacts (SAN-1774) are optional and off without their own store. Only after the runtime upgrade, provision a dedicated private versioned bucket (S3, GCS or Azure) with supported ARTIFACTS_STORE and ARTIFACTS_BUCKET plus provider-specific settings and dedicated credentials. Use ARTIFACTS_PUBLIC_HOST on a separate origin with TLS for framed pages/share links; do not reuse the app origin. Keep old object versions, verify startup versioning/stale-write probe, exports, permission revocation and snapshot recovery. For page compilation, verify controlled package registry access (ARTIFACTS_NPM_REGISTRY). Keep public links/external invitations disabled for private MDE QA; enable only with explicit policy and security proof. Upstream Compose includes a digest-pinned MinIO option; reuse it for authorized local experiments rather than building a new artifact backend. See [v1.2.5 storage requirements](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.5).

## 5. Deployment and recovery checkpoints

1. Verify accepted source, CI, target service, volume, pinned image, compatible schema and current backup. Review [upstream deployment](../deployment.md) and [API/migration rules](../api-and-migrations.md).
2. Build/deploy the exact image to the isolated service. Record commit/digest and sanitized logs. Keep Fintech intact.
3. Check /health, authenticated API, unique bot seed, real model stream; as integrations become available check private Mastra connection and actor-scoped Supabase reads.
4. Prove restart, history replay, two-user denial and applicable user journeys. Health alone is insufficient.
5. Restore proof: inventory OpenBot native database, Intelligence conversations, optional Mastra checkpoints, optional artifact bucket versions and canonical business Supabase separately. Back up each using its supported method. The OpenBot volume alone does not back up remote conversations or business data.
6. Before migration, quiesce workspace writes, channels, routines and agent runs; drain in-flight work. Capture OpenBot, Intelligence, any Mastra checkpoints and enabled artifact store versions at a coordinated checkpoint using supported provider methods, and record their timestamps, mapping counts, checksums, encryption key reference, deployment identity and image/schema versions in a private manifest. If a provider cannot export a consistent snapshot, record the limitation and do not claim complete recoverability. Resume writes after the checkpoint. Restore into an isolated target with matching image and keys; reconcile channel/thread and resource mappings, verify transcript replay and grants, reconcile artifact metadata and object versions when enabled, and check for orphan or duplicate records. Do not roll back the canonical shared business database as part of a workspace restore; reconcile business action receipts separately.
7. On failure, stop promotion, preserve logs and existing data; verify schema compatibility before rollback. Do not downgrade against a migrated DB or delete migration journal rows. Never destroy the Fintech volume.

Public launch needs explicit authorization; development work can proceed now without deferred business gates while preserving technical security.

## Official references

[Railway Dockerfiles](https://docs.railway.com/builds/dockerfiles) · [Healthchecks](https://docs.railway.com/deployments/healthchecks) · [Volumes](https://docs.railway.com/volumes) · [Backups](https://docs.railway.com/volumes/backups) · [Private networking](https://docs.railway.com/networking/private-networking) · [OpenBot deployment](../deployment.md) · [Configuration](../configuration.md) · [Upstream upgrades](../upstream-upgrades.md).
