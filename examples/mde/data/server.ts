import { SQL } from "bun";
import { createProfileHandler, PROFILE_PATH } from "./profile-http";
import { checkProfileReadiness, profileStore } from "./provision";

// This service owns only the MDE profile endpoint, not native authentication.
export function serveProfile(
  handler: ReturnType<typeof createProfileHandler>,
  hostname: string,
  port: number,
  readiness?: () => Promise<void>,
) {
  return Bun.serve({
    hostname,
    port,
    idleTimeout: 30,
    maxRequestBodySize: 1024,
    async fetch(request) {
      if (
        request.method === "GET" &&
        new URL(request.url).pathname === "/health"
      ) {
        // Process liveness only; a real profile request proves DB readiness.
        return new Response("ok", { headers: { "Cache-Control": "no-store" } });
      }
      // Private network only; the ingress never forwards /ready here.
      if (
        request.method === "GET" &&
        new URL(request.url).pathname === "/ready" &&
        readiness
      ) {
        const headers = { "Cache-Control": "no-store" };
        try {
          await readiness();
          return new Response("ok", { headers });
        } catch {
          return new Response("unavailable", { status: 503, headers });
        }
      }
      if (new URL(request.url).pathname !== PROFILE_PATH) {
        return new Response(null, { status: 404 });
      }
      return handler(request);
    },
  });
}

function assertDedicatedProfileDatabase(url: URL): void {
  // This deployment is intentionally pinned to the fresh business project's
  // verified session pooler. Never accept native or migration-owner credentials.
  if (
    url.protocol !== "postgresql:" ||
    url.hostname !== "aws-2-us-east-1.pooler.supabase.com" ||
    url.port !== "5432" ||
    url.pathname !== "/postgres" ||
    url.username !== "mde_profile_login.gczueoawsjyockieqqqg" ||
    !url.password ||
    url.hash ||
    url.search
  ) {
    throw new Error("Dedicated MDE profile session pooler required");
  }
}

export function profileRuntimeConfig(env: NodeJS.ProcessEnv) {
  const origin = new URL(env.MDE_OPENBOT_ORIGIN ?? "");
  const issuer = env.MDE_IDENTITY_ISSUER;
  const organizationId = env.MDE_OPENBOT_ORGANIZATION_ID;
  const url = new URL(env.MDE_PROFILE_DATABASE_URL ?? "");
  const port = Number(env.PORT ?? "3002");
  const ca = env.MDE_PROFILE_CA_PEM;
  if (
    origin.protocol !== "https:" ||
    origin.href !== `${origin.origin}/` ||
    origin.username ||
    origin.password ||
    !issuer ||
    issuer !== issuer.trim() ||
    issuer.length > 256 ||
    !organizationId ||
    organizationId !== organizationId.trim() ||
    organizationId === "." ||
    organizationId === ".." ||
    organizationId.includes("/") ||
    organizationId.includes("\\") ||
    [...organizationId].some(
      (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
    ) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !ca ||
    !ca.includes("-----BEGIN CERTIFICATE-----")
  ) {
    throw new Error("Invalid MDE profile runtime configuration");
  }
  assertDedicatedProfileDatabase(url);
  return {
    authority: { origin: origin.origin, issuer, organizationId },
    url,
    ca,
    port,
  };
}

if (import.meta.main) {
  try {
    const config = profileRuntimeConfig(process.env);
    config.url.searchParams.set("sslmode", "verify-full");
    const db = new SQL({
      url: config.url.toString(),
      tls: { ca: config.ca, rejectUnauthorized: true },
      max: 4,
      connectionTimeout: 5,
      idleTimeout: 30,
    });
    const server = serveProfile(
      createProfileHandler(config.authority, profileStore(db)),
      "::",
      config.port,
      () => checkProfileReadiness(db),
    );
    const stop = async () => {
      await server.stop(true);
      await db.close({ timeout: 5 });
      process.exit(0);
    };
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
    console.info("MDE private profile service started");
  } catch {
    // URL parse errors can include the password. Never log the raw error.
    console.error("MDE private profile service configuration failed");
    process.exit(1);
  }
}
