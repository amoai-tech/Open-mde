// Shared-database QA only. Production code never accepts this loopback alias.
// Reuse disposable smoke credentials and refuse non-loopback or hosted URLs.
import assert from "node:assert/strict";
import { Pool } from "pg";
import {
  APPROVED_SUPABASE_PROJECT,
  composePrivateWorkflowStorage,
  initializePrivateWorkflowStorage,
  privateWorkflowPool,
  verifyPrivateWorkflowRuntime,
} from "../src/mastra/private-workflow-storage";

export async function sharedFixturePool(
  mode: "owner" | "runtime",
): Promise<Pool> {
  const role = mode === "owner" ? "mde_mastra_owner" : "mde_mastra_runtime";
  const raw =
    (mode === "owner"
      ? process.env.MDE_MASTRA_STORAGE_OWNER_URL
      : process.env.MDE_MASTRA_STORAGE_URL) ?? "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    // Never print the raw value: a malformed URL can contain the password.
    throw new Error("Invalid shared fixture storage URL");
  }
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mde_mastra");
  assert.equal(url.username, role);
  assert(url.port && url.password && !url.search && !url.hash);
  assert(process.env.MDE_MASTRA_STORAGE_CA);
  // Production validation deliberately rejects loopback, so prove the real
  // approved-host allowlist separately (no connection), then use a raw pool for
  // the disposable QA database. The unit test covers hosted URL rejection.
  const approved = new URL(url.href);
  approved.hostname = `db.${APPROVED_SUPABASE_PROJECT}.supabase.co`;
  approved.pathname = "/postgres";
  approved.port = "5432";
  const validationPool = privateWorkflowPool(
    {
      MDE_MASTRA_STORAGE_TARGET: "supabase",
      MDE_MASTRA_STORAGE_CA: process.env.MDE_MASTRA_STORAGE_CA,
      ...(mode === "owner"
        ? { MDE_MASTRA_STORAGE_OWNER_URL: approved.href }
        : { MDE_MASTRA_STORAGE_URL: approved.href }),
    },
    mode,
  );
  await validationPool.end();
  url.pathname = "/postgres";
  return new Pool({
    connectionString: url.href,
    ssl: {
      ca: process.env.MDE_MASTRA_STORAGE_CA,
      rejectUnauthorized: true,
    },
    max: 4,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
}

export async function openSharedFixture() {
  const pool = await sharedFixturePool("runtime");
  try {
    await verifyPrivateWorkflowRuntime(pool, "supabase");
    return {
      pool,
      storage: composePrivateWorkflowStorage(pool, "runtime", "supabase"),
    };
  } catch (error) {
    await pool.end();
    throw error;
  }
}

if (import.meta.main) {
  const mode = process.argv[2];
  const pool = await sharedFixturePool(mode === "init" ? "owner" : "runtime");
  try {
    if (mode === "init") {
      await initializePrivateWorkflowStorage(pool, "supabase");
    } else if (mode === "deny") {
      await assert.rejects(
        verifyPrivateWorkflowRuntime(pool, "supabase"),
        /Private Mastra/,
      );
    } else {
      assert.equal(mode, "verify");
      await verifyPrivateWorkflowRuntime(pool, "supabase");
    }
    console.log(`Shared database fixture: ${mode} PASS`);
  } finally {
    await pool.end();
  }
}
