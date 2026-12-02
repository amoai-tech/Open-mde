# MDE tenant (SAN-1717)

This package adapts the official Fintech example for one default customer-facing Ask MDE Bot and ten shared skills. The original Fintech package remains unchanged.

Build from the repository root:

```sh
docker build -f examples/mde/Dockerfile -t mde-openbot:dev .
```

The Dockerfile builds the native OpenBot frontend from this checkout with the MDE tenant selected, then replaces the prebuilt web assets in the pinned server image. Branding is compile-time, so copying only brand.yaml is not sufficient. The build uses the pinned upstream Bun image and frozen lockfile; no provider keys are needed to build. The browser title and installable app name match MDE AI; upstream icons are retained.

The base image is pinned to the official v1.2.7 release manifest. The model reference is inherited from the Fintech example; real provider access was verified with a synthetic completed chat in isolated QA; this does not prove MDE business integration. No secrets are included. Supply the deployment environment securely. Remove `TENANT_PACKAGE_DIR` from any copied environment to use the MDE image default, or explicitly set `TENANT_PACKAGE_DIR=../examples/mde`. An inherited Fintech value overrides the Dockerfile default and loads the wrong tenant. Never point operational database migrations at the MDE business Supabase database.

This package is for isolated development QA only: do not connect private business records or expose it to customers until SAN-1719 and SAN-1720 prove actor authorization and transaction idempotency. The viewing and bookings skills are instructions only, with no business tools granted by this package.

No package channels are seeded: use supported per-user conversation creation and membership. No unconnected knowledge sources are declared. Skill tool declarations do not grant apps. Exa and Firecrawl are supplementary; MDE business tools and Mastra router integration remain SAN-1720. The built-in Bot is a development baseline until the supported remote adapter and actor context are proven.

Do not apply this package blindly to the existing Fintech volume: the current manually created MDE Bot and private /rentals skill could collide or survive package seeding. Verify supported migration/retirement and preserve existing records. Shared browser/computer is not a tenant boundary. Keep the current reference deployment unchanged until boot, reseed, two-user isolation, grants and actual MDE journeys pass. See SAN-1719 for identity integration.

References: https://github.com/CopilotKit/OpenBot/blob/v1.2.2/docs/configuration.md#tenant-package and https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.2.
