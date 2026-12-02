# Railway and Docker proof

Use existing Railway/OpenBot services, native managed harness and tenant packaging. Build agent-mastra/Dockerfile from repository root with its frozen lockfile and build-time bundle; no provider keys in build layers. The MDE tenant image is separate from the agent image. Verify actual image digest, revision, env references and private network, health and authenticated capability/run path; preserve Fintech volumes and legacy Vercel application.

Use isolated QA, existing rollback image, correct target and two-user smoke; don't deploy for developer-only skill changes. Standalone example is a protocol demo, not an MDE release target. No Mastra Platform provisioning or public cutover by default. Inspect Studio only on an authorized protected development endpoint.

## Local proof before deployment

For a runtime change, run the focused harness tests from the repository root as described in [testing gates](testing-gates.md), then build from that root using `docker build -f agent-mastra/Dockerfile -t mde-mastra:qa .`. Review image and pinned lockfile, verify the deployed revision and health on the authorized QA service, exercise native guidance and an authenticated tool round trip, restart and check state. A developer-only PR has no deployment requirement.

Official: [deployment](https://mastra.ai/docs/deployment/overview).
