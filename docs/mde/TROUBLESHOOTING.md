# MDE OpenBot — Troubleshooting

[Architecture](ARCHITECTURE.md) · [Deployment](DEPLOYMENT.md) · [Testing](TESTING.md)

## 1. Diagnose first

Identify the failing boundary: build, tenant, operational database, Intelligence, auth, agent transport, business data, UI or transaction. Confirm exact commit, environment and actor; fix the owning layer rather than adding a duplicate system.

```sh
git status --short --branch
git log -1 --oneline
git worktree list
docker ps -a --format '{{.Names}} {{.Status}} {{.Ports}}'
gh pr list --repo amoai-tech/Open-mde --state open
```

Inspect only the intended service's logs. Redact secrets and private data before sharing. Never dump all env values, reset live databases, delete volumes or weaken RLS to make a test pass.

## 2. Setup and deployment

| Problem | Likely cause | Fix and proof |
| --- | --- | --- |
| Fintech appears instead of MDE | Wrong image or tenant override | Set TENANT_PACKAGE_DIR=../examples/mde, build MDE Dockerfile; check title and seed |
| Title wrong but tenant correct | Branding compiled in web assets | Rebuild branded frontend; do not just copy YAML |
| Install token refusal | Local single-user token missing | Configure the private startup token; verify protected-route status with missing, invalid and valid tokens. Team single-user mode is not a sign-in boundary. Use dedicated network and supported auth for shared QA |
| Public startup refused | Single-user mode or missing auth | Supported authenticated HTTPS and exact origins; never bypass |
| 502 | Wrong port, DB/init, entitlement or startup | Wait for /health with bounded retry; inspect startup logs and protected API separately |
| PostgreSQL init fails on nonempty directory | Local embedded volume mounted too deep (lost+found) | New isolated mount at /var/lib/postgresql, preserve source |
| Extension owner/migration error | Incorrect DB target or incompatible history | Stop, inspect migration contract; restore compatible backup; never change MDE business DB for OpenBot |
| Lost workspace after restart | Missing native DB/local volume or different deployment identity | Compare native DB target or local mount, original keys, deployment identity and Intelligence scope; restore from a coordinated checkpoint and reconcile thread mappings |
| Duplicate bot | Reused seed identity/Fintech volume | Preserve history; verify migration plan; use fresh isolated QA |
| Healthy URL shows old code | Wrong service or stale image | Compare exact commit, digest, tenant and API |
| Provider refuses model | Wrong key, entitlement, endpoint or model | Verify actual supported provider; do not silently switch |
| Build fails | Wrong Bun/lock/cache | Pinned Bun 1.4.3, frozen install; inspect exact error |
| Railway health green then service fails | Deployment check is not continuous monitoring | Inspect logs and configure independent monitoring |

See [Railway healthchecks](https://docs.railway.com/deployments/healthchecks) and [volumes](https://docs.railway.com/volumes).

## 3. Identity and data

| Problem | Likely cause | Fix and proof |
| --- | --- | --- |
| Customer cannot log in | Native Google OAuth callback, session or actor mapping | Verify SAN-1760 issuer/subject mapping and SAN-1719 journey; no second login or email-only linking |
| Private chats/files visible to others | Shared default org or computer treated as isolation | Disable affected access; prove two-user isolation |
| Broker reads another business | Membership or RLS missing | Resolve actual membership/ownership server-side; test direct denial |
| Supabase 401/403 | Token or policy failure | Verify actor, expiry, project and RLS; no service-role fallback |
| Rental search empty | Missing inventory, filters, embeddings or stale business predicate | Compare structured/semantic results and canonical phase; fix owner |
| Hybrid search fails | Embedding provider/dimension/RPC mismatch | Verify actual embedding model and column dimension in fresh schema; fallback only for retrieval failure |
| Price/pin missing | Projection incomplete or unknown data | Hydrate canonical record through same actor; preserve null |
| Development event hidden | Legacy predicate copied into fresh schema | Fix canonical event development-phase behavior while retaining private protections |

## 4. Mastra and interactive UI

| Problem | Likely cause | Fix and proof |
| --- | --- | --- |
| Ask MDE cannot search | Built-in bot or unconnected skill | Verify actual Mastra tool grant and streamed result |
| Remote bot absent | Empty endpoint omitted by seed | Confirm private reachable endpoint before switching stable bot |
| Agent 401 | Service credential mismatch | Verify x-openbot-agent-token contract; deny missing/invalid |
| Missing method/protocol error | Wrong CopilotKit runtime route | Use native Mastra HTTP adapter, no second runtime |
| Agent sees wrong user | Service token mistaken for user identity | Verify per-run actor and resource/thread scope |
| Plain JSON instead of cards | Wrong schema/renderer or missing grant | Verify installed native A2UI catalog and actual typed payload |
| Map absent | Baseline standard catalog excludes Map, or missing coordinates | Verify supported extension; honest text fallback |
| Refresh loses transcript | Wrong Intelligence thread mapping or replay | Verify canonical mapping and reconnect |
| Stop/Retry duplicates action | Missing stable idempotency key | Retry the canonical action contract with the same stable idempotency key (`Idempotency-Key` where supported); verify one persisted receipt. If its deduplication window expired, reconcile the existing receipt before retrying. |

## 5. Candidate v1.2.7 runtime and Artifacts

| Problem | Fix and proof |
| --- | --- |
| Native migration error | Verify exact source/image, migration head and isolated DB target. Rehearse restore-backup per v1.2.7 policy; do not downgrade migrated DB. |
| Long tool run stalls or provider returns 429 | Verify actual upgrade, progress and backoff; retry reads only where safe and keep stable action idempotency. |
| Artifact API unavailable | Confirm optional store is enabled, supported provider and separate versioned bucket pass probe; do not add a custom editor. |
| Artifact startup probe fails | Verify versioning, dedicated credentials and stale-write protection; never expire historical objects accidentally. |
| Artifact page blank | Check separate ARTIFACTS_PUBLIC_HOST origin, TLS, registry and browser CSP; never weaken isolation. |
| Old session cannot open artifact | Verify v1.2.6+ permission fix; test actual viewer authorization, do not grant broad access. |
| Hosted Desktop return address fails | Verify v1.2.7 server; inspect sanitized hosted-sign-in-refused reason and metrics. Native Google login is a separate path. |

## 6. Transactions and CI

| Problem | Fix |
| --- | --- |
| Booking claimed without DB record | Treat as failed; verify authorized atomic transaction and receipt |
| Duplicate lead/showing/ticket | Fix canonical idempotency/uniqueness and concurrent retry |
| Stripe webhook/payment failure | Use authorized test account; validate event signature/identity and persisted state |
| CI verify fails | Open exact failing job; reproduce and correct real failure, rerun |
| Optional checks skipped | Verify classifier and affected paths; distinguish missing proof |
| Merge blocked | Inspect exact required checks and head; override is not validation |
| Worktree behind | Fetch base, check dependencies and dirty state; sync without overwriting work |

## 7. Escalation checklist

- [ ] Reproduce exact commit, isolated target, verified QA actor.
- [ ] Identify first failing boundary and existing Linear owner.
- [ ] Record sanitized error, affected file/API/RPC, expected versus observed.
- [ ] Apply smallest correction and focused regression plus real boundary test.
- [ ] Confirm no technical security bypass, new business gate or unrelated data changes.
- [ ] Attach proof, remaining blocker and next action to existing issue/PR.

[Upstream deployment](../deployment.md) · [Configuration](../configuration.md) · [API rules](../api-and-migrations.md) · [CI guidance](../../CONTRIBUTING.md) · [MDE roadmap](https://linear.app/amo100/view/mde-open-773f4550cec9).
