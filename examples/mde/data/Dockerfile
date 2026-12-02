# Independent private service. Never deploy with the native OpenBot DATABASE_URL.
FROM oven/bun@sha256:14a223fa35747ec728bce300ef85888bc5f7958164d15bbba6a54b22b52a3288
WORKDIR /app
COPY examples/mde/data/identity.ts examples/mde/data/profile-http.ts examples/mde/data/profile-limits.ts examples/mde/data/provision.ts examples/mde/data/server.ts ./
USER bun
ENV PORT=3002
EXPOSE 3002
ENTRYPOINT ["bun", "server.ts"]
