# MDE OpenBot — Deployment and recovery

[Architecture](ARCHITECTURE.md) · [Testing](TESTING.md) · [Troubleshooting](TROUBLESHOOTING.md)

## 1. Railway: verified reference versus new services

Read-only Railway inspection on November 28, 2026: project `mde-openbot-dev`, environment `development`, currently contains only `openbot-fintech`. Its latest deployment status is SUCCESS; no staged changes. This is not the new MDE image.

[Railway reference service](https://railway.com/project/255e1f45-798c-49e1-b268-9d01b530ce39/service/aa24b700-2b25-43ca-94c2-f93392fa5604?environmentId=2f058b11-c64c-4747-8008-f09a82961aee) · [Reference URL](https://openbot-fintech-development.up.railway.app/)

| Setting | Existing reference (observed) | Recommendation for separate MDE service |
| --- | --- | --- |
| Source | Official ghcr.io/copilotkit/openbot image pinned by digest | Build MDE Dockerfile from accepted source; record exact commit and digest |
| Port | 3001 | 3001, align Railway PORT and SERVER_PORT if set |
| Health | /health, 600-second timeout | Retain liveness; verify actual authenticated readiness separately |
| Storage | openbot-fintech-data, 500 MB, /var/lib/postgresql | New independent volume at same parent path; size using measured usage and growth |
| Region / replicas | US East (iad), one replica | Start with one replica; choose region based on measured latency and data locality |
| Restart | Max three retries configured | Preserve bounded recovery; alert on recurring failure |
| Identity | Existing Google OAuth and deployment variables present | Separate stable MDE identity and supported auth; SAN-1719 proves Supabase identity |
| Backup | Not verified in this inspection | Inspect actual backup schedule/restore; configure new service backups before migration |
| Mastra | No separate service | Private service, no public domain |
| Business data | Not verified by reference health | Existing Supabase, accessed by authorized tool service |

Variable names, not values, were inspected. No Railway settings, credentials or volumes were changed. Do not overwrite the working reference or copy its entire environment into MDE.

## 2. Recommended Railway architecture

```mermaid
flowchart LR
    U["Authorized QA browser"] --> W["New MDE OpenBot HTTPS"]
    W --> V["Dedicated MDE volume"]
    W --> I["Separate Intelligence project"]
    W --> M["Private Mastra service"]
    M --> S["Existing Supabase"]
    M --> P["Authorized providers"]
    F["Fintech reference"] --> FV["Existing Fintech volume"]
```

### New MDE service checklist

- [ ] Create a distinct service in the development environment. Connect the Open-mde repository at repository root (the Dockerfile needs root workspace files). Set `RAILWAY_DOCKERFILE_PATH=examples/mde/Dockerfile`; alternatively use a separately published immutable MDE image. The Fintech image source does not build MDE.
- [ ] Attach a dedicated volume at `/var/lib/postgresql`, not its data subdirectory. Set `EMBEDDED_POSTGRES=on`, leave `DATABASE_URL` unset/empty. Never use the MDE business database for OpenBot migrations.
- [ ] Set `TENANT_PACKAGE_DIR=../examples/mde`, stable unique `DEPLOYMENT_ID`, fresh private `KEY_ENCRYPTION_KEY`, authorized Intelligence URLs/project key and supported model credential. Use 1Password/Railway secret management; no values in PRs.
- [ ] Configure supported authenticated access with exact HTTPS origins, callback URLs and admin scope. Do not expose single-user QA mode publicly. Before consumer auth is proven, restrict access to authorized synthetic QA; do not weaken authentication.
- [ ] Use `/health` for deployment liveness. Check actual API, seed, model and dependency readiness separately; configure continuous monitoring because Railway's deployment check is not ongoing monitoring.
- [ ] Add private Mastra only once the pinned harness is ready. Use its actual Railway private DNS name and listening port, verify bind address and network connectivity. Verify service token and per-run actor authorization independently. No public Mastra domain.
- [ ] Preserve shared-computer privacy: no unrelated customer computer access until real isolation passes.
- [ ] Verify exact commit/image digest, authenticated smoke, restart and backups. Do not promote or delete the source until restore proof.

A volume-backed Railway service may have brief redeploy downtime; plan maintenance accordingly. Do not assume adding replicas to one attached volume provides high availability. Record storage usage and available capacity before selecting size. The existing 500 MB is a measurement of provisioned capacity, not a recommended minimum or current usage.

## 3. Local development

Use Docker and pinned Bun 1.4.3. Build from root:

```sh
docker build -f examples/mde/Dockerfile -t mde-openbot:dev .
```

PR #4 supplies `examples/mde/.env.example`; PR #3 supplies `examples/mde/compose.yaml`. Verify both are merged before using them. Prefer their existing Compose workflow once unified; do not create another startup engine. The Compose file currently expects MDE_QA_DEPLOYMENT_ID, while the template uses DEPLOYMENT_ID; explicitly map and validate them before use, without printing secrets.

For isolated loopback QA, prepare ignored private `.env.mde.local` with the tenant, fresh local install token, 32-byte base64 encryption key, unique stable deployment identity, authorized isolated Intelligence settings and model key. Set OPENBOT_APP_URL and TRUSTED_ORIGINS to http://127.0.0.1:13312. Keep the secret file outside build inputs and restrict its permissions. Never copy live Fintech credentials wholesale.

Check name, volume and port are unused before first start:

```sh
docker run -d --name mde-docs-qa \
  --env-file .env.mde.local \
  -e TENANT_PACKAGE_DIR=../examples/mde \
  -e EMBEDDED_POSTGRES=on -e DATABASE_URL= \
  -e OPENBOT_SINGLE_USER=true \
  -p 127.0.0.1:13312:3001 \
  -v mde-docs-qa-data:/var/lib/postgresql \
  mde-openbot:dev
docker ps --filter name=mde-docs-qa
curl --fail --silent --show-error http://127.0.0.1:13312/health
```

Local only. Use the [documented install-token flow](../configuration.md#authentication) for access; do not share token URLs, session cookies or logs containing credentials. Verify one Ask MDE, ten skills and a synthetic chat. Restart only this container, retaining its dedicated volume. Do not expose the QA template to the public internet.

## 4. Deployment and recovery checkpoints

1. Verify accepted source, CI, target service, volume, pinned image, compatible schema and current backup. Review [upstream deployment](../deployment.md) and [API/migration rules](../api-and-migrations.md).
2. Build/deploy the exact image to the isolated service. Record commit/digest and sanitized logs. Keep Fintech intact.
3. Check /health, authenticated API, unique bot seed, real model stream; as integrations become available check private Mastra connection and actor-scoped Supabase reads.
4. Prove restart, history replay, two-user denial and applicable user journeys. Health alone is insufficient.
5. Restore proof: inventory OpenBot operational database, Intelligence conversations, new Mastra memory and canonical Supabase separately. Back up each using its supported method. The OpenBot volume alone does not back up remote conversations or business data.
6. Take consistent backups before migrations; protect encryption key, deployment identity, checksum and image/schema compatibility. Restore into an isolated target with matching image and keys. Verify actual records, grants, audit and conversation history, not just bot IDs.
7. On failure, stop promotion, preserve logs and existing data; verify schema compatibility before rollback. Do not downgrade against a migrated DB or delete migration journal rows. Never destroy the Fintech volume.

Public launch needs explicit authorization; development work can proceed now without deferred business gates while preserving technical security.

## Official references

[Railway Dockerfiles](https://docs.railway.com/builds/dockerfiles) · [Healthchecks](https://docs.railway.com/deployments/healthchecks) · [Volumes](https://docs.railway.com/volumes) · [Backups](https://docs.railway.com/volumes/backups) · [Private networking](https://docs.railway.com/networking/private-networking) · [OpenBot deployment](../deployment.md) · [Configuration](../configuration.md) · [Upstream upgrades](../upstream-upgrades.md).
