# Build the native web app with the MDE tenant selected. The released server
# image contains a prebuilt OpenBot-branded app, so copying YAML alone is not enough.
FROM oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643 AS web-build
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
ENV OPENBOT_BUILD_VERSION=v1.2.22
# Explicit opt-in only after the same-origin private ingress is ready.
ARG VITE_MDE_PROFILE_SYNC=0
ENV VITE_MDE_PROFILE_SYNC=$VITE_MDE_PROFILE_SYNC
# Public browser configuration only; Vite embeds these values at build time.
ARG VITE_GOOGLE_MAPS_API_KEY
ARG VITE_GOOGLE_MAPS_MAP_ID
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY
ENV VITE_GOOGLE_MAPS_MAP_ID=$VITE_GOOGLE_MAPS_MAP_ID
# The upstream generator expects an env file; the tenant value comes from ENV.
RUN touch .env \
    && bun run generate:app-config \
    && bun examples/mde/prepare-web.ts \
    && bun run --filter app build

# OpenBot v1.2.22: https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.22
# The MDE tenant CI verifies this immutable image against the signed release manifest.
FROM ghcr.io/copilotkit/openbot@sha256:b2bc2d56d814a595e699b1102db64f014b316455b3836d89ae87450581ed0133
COPY examples/mde/ /app/examples/mde/
# Keep customer bug reports local/off until external data handling is explicitly approved.
ENV OPENBOT_BUG_REPORTS=off
# Native MDE model default; an explicit deployment environment can override it.
ENV BOT_PROVIDER=openai BOT_MODEL=gpt-6-luna
ENV TENANT_PACKAGE_DIR=../examples/mde
RUN rm -rf /app/app/dist
COPY --from=web-build /src/app/dist/ /app/app/dist/
