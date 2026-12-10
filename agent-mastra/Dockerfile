# Mastra, as a Bot: its native HTTP server runs in Bun.
# OpenBot translates AG-UI through its managed bridge; there is no AG-UI route here.
FROM oven/bun:1.4-alpine

WORKDIR /app
COPY agent-mastra/package.json agent-mastra/bun.lock ./
RUN bun install --frozen-lockfile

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
# Rental source resolves zod from the same installed harness dependency tree.
RUN ln -s /app/node_modules /examples/node_modules \
  && chown -R root:bun /app/src /app/examples /examples/mde /shared /app/package.json /app/bun.lock /app/node_modules \
  && chmod -R g+rX /app/src /app/examples /examples/mde /shared /app/package.json /app/bun.lock /app/node_modules

# Built at image time, not at start: `mastra start` runs a bundle, and building on every container
# start would put a build step in front of a person waiting for a Bot.
RUN bunx mastra build --dir src/mastra

ENV PORT=4213
EXPOSE 4213
# The built harness only needs read access to its bundle and tenant package.
USER bun
# CLI imports its bundled provider clients before it loads the agent entry.
# Preload the same normalization used by source-mode imports; call the pinned
# installed CLI bin directly so startup never downloads another version.
CMD ["bun", "--preload", "/app/src/mastra/provider-env.ts", "/app/node_modules/mastra/dist/index.js", "start"]
