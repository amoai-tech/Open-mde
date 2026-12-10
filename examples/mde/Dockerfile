# Build the native web app with the MDE tenant selected. The released server
# image contains a prebuilt OpenBot-branded app, so copying YAML alone is not enough.
FROM oven/bun@sha256:14a223fa35747ec728bce300ef85888bc5f7958164d15bbba6a54b22b52a3288 AS web-build
WORKDIR /src
COPY package.json bun.lock tsconfig.base.json ./
COPY app/package.json app/package.json
COPY shared/package.json shared/package.json
COPY extension/package.json extension/package.json
COPY management-agent/package.json management-agent/package.json
COPY tokens/package.json tokens/package.json
RUN bun install --frozen-lockfile --ignore-scripts
COPY app/src/ app/src/
COPY app/public/ app/public/
COPY app/index.html app/artifact-print.html app/vite.config.ts app/tsconfig.json app/
COPY shared/ shared/
COPY release-policy.json ./
COPY tokens/ tokens/
COPY scripts/generate-app-config.ts scripts/generate-app-config.ts
COPY examples/mde/ examples/mde/
ENV TENANT_PACKAGE_DIR=../examples/mde
ENV OPENBOT_BUILD_VERSION=v1.2.14
# Explicit opt-in only after the same-origin private ingress is ready.
ARG VITE_MDE_PROFILE_SYNC=0
ENV VITE_MDE_PROFILE_SYNC=$VITE_MDE_PROFILE_SYNC
# The upstream generator expects an env file; the tenant value comes from ENV.
RUN touch .env \
    && bun run generate:app-config \
    && bun examples/mde/prepare-web.ts \
    && bun run --filter app build

# OpenBot v1.2.14: https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.14
# The MDE tenant CI verifies this immutable image against the signed release manifest.
FROM ghcr.io/copilotkit/openbot@sha256:708b648d6c233b20306bfd0dbc08f573efe18d367a1a8dcec14686e599ecbae7
COPY examples/mde/ /app/examples/mde/
# Keep customer bug reports local/off until external data handling is explicitly approved.
ENV OPENBOT_BUG_REPORTS=off
# Native MDE model default; an explicit deployment environment can override it.
ENV BOT_PROVIDER=openai BOT_MODEL=gpt-6-luna
ENV TENANT_PACKAGE_DIR=../examples/mde
RUN rm -rf /app/app/dist
COPY --from=web-build /src/app/dist/ /app/app/dist/
