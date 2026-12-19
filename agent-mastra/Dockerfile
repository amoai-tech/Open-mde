# Mastra, as a Bot: its native HTTP server runs in Bun.
# OpenBot translates AG-UI through its managed bridge; there is no AG-UI route here.
FROM oven/bun:1.4.5-alpine@sha256:da816670775f4c2b4e990b6b1847cf5540dcdc721a42033dd331ce7a88ba6a3b AS build

WORKDIR /app
COPY agent-mastra/package.json agent-mastra/bun.lock ./
# Without the dev dependencies: the AG-UI bridge and client are for the tests, which dial this Bot
# as OpenBot does.
RUN bun install --frozen-lockfile --production

COPY shared/listen-port.ts /shared/listen-port.ts
COPY shared/authority-kernel.ts /shared/authority-kernel.ts
COPY shared/model-call-policy.ts /shared/model-call-policy.ts
COPY shared/model-call-policy.json /shared/model-call-policy.json
COPY shared/model-pass.ts /shared/model-pass.ts
COPY shared/model-providers.ts /shared/model-providers.ts
COPY shared/model-providers.json /shared/model-providers.json
COPY shared/plan-reminder.ts /shared/plan-reminder.ts
COPY shared/reasoning-tags.ts /shared/reasoning-tags.ts
COPY shared/reasoning-tags.json /shared/reasoning-tags.json
COPY agent-mastra/src ./src
# MDE reads the same versioned tenant prompt as the OpenBot package.
COPY examples/mde/agents.yaml /app/examples/mde/agents.yaml
# The harness source is /app/src/mastra; ../../../examples resolves to /examples.
COPY examples/mde/rentals /examples/mde/rentals

# Built at image time, not at start: `mastra start` runs a bundle, and building on every container
# start would put a build step in front of a person waiting for a Bot.
RUN bunx mastra build --dir src/mastra

# Mastra's standalone output includes its own production dependencies.
# Keep the CLI/platform tree and intermediate artifacts in the build stage.
FROM oven/bun:1.4.5-alpine@sha256:da816670775f4c2b4e990b6b1847cf5540dcdc721a42033dd331ce7a88ba6a3b
WORKDIR /app
COPY --from=build --chmod=644 /app/package.json ./package.json
COPY --from=build /app/.mastra/output ./.mastra/output
COPY --from=build --chmod=644 /app/src/mastra/provider-env.ts ./src/mastra/provider-env.ts
COPY --from=build --chmod=644 /app/examples/mde/agents.yaml ./examples/mde/agents.yaml
# COPY --chmod may also apply to implicit parent directories; ensure bun can traverse them.
RUN chmod 755 /app/src /app/src/mastra /app/examples /app/examples/mde

ENV PORT=4213 NODE_ENV=production MASTRA_PROJECT_ROOT=/app
EXPOSE 4213
USER bun
# Preserve the CLI's production working directory and provider normalization.
WORKDIR /app/.mastra/output
CMD ["bun", "--preload", "/app/src/mastra/provider-env.ts", "index.mjs"]
