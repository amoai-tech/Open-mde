# Railway and Docker proof

Use existing Railway/OpenBot services, native managed harness and tenant packaging. Build agent-mastra/Dockerfile from repository root with its frozen lockfile and build-time bundle; no provider keys in build layers. The MDE tenant image is separate from the agent image. Verify actual image digest, revision, env references and private network, health and authenticated capability/run path; preserve Fintech volumes and legacy Vercel application.

Use isolated QA, existing rollback image, correct target and two-user smoke; don't deploy for developer-only skill changes. Standalone example is a protocol demo, not an MDE release target. No Mastra Platform provisioning or public cutover by default. Inspect Studio only on an authorized protected development endpoint.

Official: [deployment](https://mastra.ai/docs/deployment/overview).
