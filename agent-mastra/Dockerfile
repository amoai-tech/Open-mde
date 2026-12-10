# Mastra, as a Bot: its native HTTP server runs in Bun.
# OpenBot translates AG-UI through its managed bridge; there is no AG-UI route here.
FROM oven/bun:1.4-alpine AS build

WORKDIR /app
COPY agent-mastra/package.json agent-mastra/bun.lock ./
# Set dependency permissions in the install layer to avoid copying the tree into a later layer.
RUN bun install --frozen-lockfile \
  && chown -R root:bun /app/node_modules \
  && chmod -R g+rX /app/node_modules

COPY shared/listen-port.ts /shared/listen-port.ts
COPY shared/model-pass.ts /shared/model-pass.ts
COPY shared/model-providers.ts /shared/model-providers.ts
COPY shared/model-providers.json /shared/model-providers.json
COPY shared/plan-reminder.ts /shared/plan-reminder.ts
COPY agent-mastra/src ./src
# MDE reads the same versioned tenant prompt as the OpenBot package.
COPY examples/mde/agents.yaml /app/examples/mde/agents.yaml
COPY examples/mde/rentals /examples/mde/rentals
COPY examples/mde/data/identity.ts /examples/mde/data/identity.ts
# Three parent traversals from /app/src/mastra resolve to /examples, not /app/examples.
# Rental source resolves zod from the same installed harness dependency tree.
RUN ln -s /app/node_modules /examples/node_modules \
  && chown -R root:bun /app/src /app/examples /examples/mde /shared /app/package.json /app/bun.lock \
  && chmod -R g+rX /app/src /app/examples /examples/mde /shared /app/package.json /app/bun.lock

# Built at image time, not at start: `mastra start` runs a bundle, and building on every container
# start would put a build step in front of a person waiting for a Bot.
RUN bunx mastra build --dir src/mastra

# Mastra's standalone output includes its own production dependencies.
# Keep the CLI/platform tree and intermediate artifacts in the build stage.
FROM oven/bun:1.4-alpine
WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/.mastra/output ./.mastra/output
COPY --from=build /app/src/mastra/provider-env.ts ./src/mastra/provider-env.ts
COPY --from=build /app/examples/mde/agents.yaml ./examples/mde/agents.yaml

ENV PORT=4213 NODE_ENV=production MASTRA_PROJECT_ROOT=/app
EXPOSE 4213
USER bun
# Preserve the CLI's production working directory and provider normalization.
WORKDIR /app/.mastra/output
CMD ["bun", "--preload", "/app/src/mastra/provider-env.ts", "index.mjs"]
