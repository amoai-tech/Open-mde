---
name: 1password
description: "Use when a development task requires credential references, authorized QA login, environment mounts, secret availability checks or secret handling. Not for reading or exposing credential values."
---

# 1Password — secret references only

Read [credential reference guide](../../../docs/1password.md). Use the connected 1Password developer environment tools when available, or an authorized CLI reference flow. Do not invent vault/item names, inspect plaintext env files, or expose values.

1. Verify the requested target environment (development/test versus production), actual credential variable names and authorized account. Use existing approved integrations first.
2. If the local MCP server is available, authenticate with user-approved connection, list environments, select the correct one, then list variable names only. Check existing mount before creating a duplicate. Mount/update only with explicit scope and authorization.
3. If using CLI, resolve verified `op://` references at process runtime with `op run`; never run commands that print secret contents, use shell tracing or commit plaintext env. Keep env and logs private.
4. QA: use authorized dedicated user fixtures and scoped provider credentials, not personal profiles or public single-user mode. Verify real sign-in/action success by redacted status and read-back, not secret display.
5. If access fails, report the exact missing variable or authorization requirement; do not bypass prompts, export secrets to chat or guess credentials.

Official [developer environments](https://www.1password.dev/environments) and [CLI references](https://developer.1password.com/docs/cli/secret-references/).

**Output:** environment, variable names/availability, safe verification status and blocker; never a secret.
