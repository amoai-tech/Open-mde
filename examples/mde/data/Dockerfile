# Independent private service. Never deploy with the native OpenBot DATABASE_URL.
FROM oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643
WORKDIR /app
COPY examples/mde/data/identity.ts examples/mde/data/profile-http.ts examples/mde/data/profile-limits.ts examples/mde/data/provision.ts examples/mde/data/server.ts ./
USER bun
ENV PORT=3002
EXPOSE 3002
ENTRYPOINT ["bun", "server.ts"]
