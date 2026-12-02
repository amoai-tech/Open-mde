# 1Password reference guide

Use existing authorized 1Password developer environments and scoped credentials. This document contains no actual secret references or values; confirm the existing vault, item and field names before creating references.

| Integration | Credential category |
| --- | --- |
| OpenBot | Installation/encryption and approved Intelligence configuration |
| Supabase | Project URL, approved public key, server-only credentials |
| Mastra/model provider | Scoped provider keys |
| CopilotKit | Runtime or license credentials when required by pinned setup |
| Railway/GitHub/Linear/Vercel | Authorized integration or scoped token |
| Maps/Stripe/Exa/Firecrawl | Appropriate development/test provider keys |

Read the actual configuration for variable names. Prefer already-connected tools. If available, use 1Password MCP authentication and environment metadata (names only); do not read a mounted env file to verify it. Create/update environments or mounts only when authorized. Otherwise use verified CLI references through `op run` with a private ignored local env-reference file; placeholders are not known credentials. Do not use `op read` to expose secrets, shell tracing, raw env dumps, or browser credential injection. Never commit plaintext secrets.

Separate development/test/production; use approved QA users, least privilege and provider-side secret stores for hosted services. Report missing variable names and redacted success/failure. Do not change real credentials during skill setup.

Official: [Developer environments](https://www.1password.dev/environments), [CLI](https://developer.1password.com/docs/cli/), [secret references](https://developer.1password.com/docs/cli/secret-references/), [service accounts](https://developer.1password.com/docs/service-accounts/).
