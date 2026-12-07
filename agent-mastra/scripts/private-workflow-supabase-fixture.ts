// Shared-database QA only. Production code never accepts this loopback alias.
// Reuse disposable smoke credentials and refuse non-loopback or hosted URLs.
import assert from "node:assert/strict";
import { Pool } from "pg";
import {
  composePrivateWorkflowStorage,
  initializePrivateWorkflowStorage,
  verifyPrivateWorkflowRuntime,
} from "../src/mastra/private-workflow-storage";

export function sharedFixturePool(mode: "owner" | "runtime") {
  const role = mode === "owner" ? "mde_mastra_owner" : "mde_mastra_runtime";
  const url = new URL(
    (mode === "owner"
      ? process.env.MDE_MASTRA_STORAGE_OWNER_URL
      : process.env.MDE_MASTRA_STORAGE_URL) ?? "",
  );
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mde_mastra");
  assert.equal(url.username, role);
  assert(url.port && url.password && !url.search && !url.hash);
  assert(process.env.MDE_MASTRA_STORAGE_CA);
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
  const pool = sharedFixturePool("runtime");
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
  const pool = sharedFixturePool(mode === "init" ? "owner" : "runtime");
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
