# Mastra, as a Bot: its native HTTP server runs in Bun.
# OpenBot translates AG-UI through its managed bridge; there is no AG-UI route here.
FROM oven/bun:1.4-alpine

WORKDIR /app
COPY agent-mastra/package.json agent-mastra/bun.lock ./
RUN bun install --frozen-lockfile

# Keep the checkout's own layout below /app: the harness imports its shared modules and the MDE
# rental tools by the same relative paths it uses in the repository, so one reviewed import works
# in both places. Flattening `agent-mastra/src` into `/app/src` would put those imports one
# directory level short and make every cross-directory import a special case.
# Only the shared modules this Bot imports: copying the whole directory would also bring
# `shared/tsconfig.json`, which extends a repository file the image does not contain.
COPY shared/listen-port.ts /app/shared/listen-port.ts
COPY shared/model-pass.ts /app/shared/model-pass.ts
COPY shared/model-providers.ts /app/shared/model-providers.ts
COPY shared/model-providers.json /app/shared/model-providers.json
COPY agent-mastra/src /app/agent-mastra/src
# MDE reads the same versioned tenant prompt as the OpenBot package.
COPY examples/mde/agents.yaml /app/examples/mde/agents.yaml
# The four rental tools are source, not generated code: the Ask MDE agent imports them from
# `mde-tools.ts`. They also import `../data/identity` for the verified-person brand that gates
# actor-token minting. Zod comes from this image's own dependency tree, not a second copy.
COPY examples/mde/rentals /app/examples/mde/rentals
COPY examples/mde/data/identity.ts /app/examples/mde/data/identity.ts
# A build uploaded from an archive can keep restrictive ownership; the image runs as the
# unprivileged `bun` user, so give that user the copied tree instead of widening it to everyone.
RUN chown -R root:bun /app/agent-mastra /app/examples /app/shared \
  && chmod -R g+rX /app/agent-mastra /app/examples /app/shared

# Built at image time, not at start: `mastra start` runs a bundle, and building on every container
# start would put a build step in front of a person waiting for a Bot.
RUN /app/node_modules/.bin/mastra build --dir agent-mastra/src/mastra

ENV PORT=4213
EXPOSE 4213
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:' + (process.env.PORT ?? 4213) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
# The built harness only needs read access to its bundle and tenant package.
USER bun
# CLI imports its bundled provider clients before it loads the agent entry.
# Preload the same normalization used by source-mode imports; call the pinned
# installed CLI bin directly so startup never downloads another version.
CMD ["bun", "--preload", "/app/agent-mastra/src/mastra/provider-env.ts", "/app/node_modules/mastra/dist/index.js", "start"]
