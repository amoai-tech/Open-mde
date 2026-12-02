# MDE database architecture

[Main AGENTS](../../../../AGENTS.md), [business DB README](../../../../supabase/README.md), [merged architecture PR #7](https://github.com/amoai-tech/Open-mde/pull/7), [SAN-1757](https://linear.app/amo100/issue/SAN-1757) and [SAN-1760](https://linear.app/amo100/issue/SAN-1760) govern the new application.

| Authority | Data / purpose | Migration owner |
| --- | --- | --- |
| Native OpenBot Google/Better Auth | Verified native session, identity and organization scope | Native runtime |
| Native PostgreSQL | Workspace configuration, native operational state | OpenBot Drizzle |
| Intelligence | Native conversation history and memory | Native runtime |
| Fresh business Supabase | Canonical profiles, business roles, records, search and transactions | One protected business SQL writer |
| Private Mastra checkpoints | Only required workflow state | Supported private store |
| Legacy MDE | Independently operational; authorized read-only source for import | Existing legacy application, never new migration runner |

Preflight: confirm target project/host and database via trusted configuration and actual read-only identity/catalog query. Compare with the approved business target in the README, never guess from a database name alone. Do not print connection strings, keys, session values or raw private records. Native DATABASE_URL is not the business connection. Verify separate credentials, effective grants and TLS. Legacy writes, native migrations on business stores and mixed migration ledgers are forbidden.

Map verified native issuer + subject to a unique stable business UUID. Do not match accounts on email alone, duplicate customer login or assume native claims are Supabase Auth claims. Inspect supported runtime transport and actual actor authorization; use existing canonical identity declarations/generated package and scoped adapter, not invented hooks. A merged draft is not hosted activation. Verify two real independent users, scope changes and revocation before claiming integration.

A live development URL is not public launch authorization. Do not cut over or repoint legacy Vercel, touch Fintech volumes or create additional databases merely to test a skill.
