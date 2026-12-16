import { expect, test } from "bun:test";
import type { Pool } from "pg";
import {
  APPROVED_SUPABASE_PROJECT,
  composePrivateWorkflowStorage,
  isPrivateWorkflowRoute,
  openPrivateWorkflowStorage,
  privateWorkflowPool,
  privateWorkflowTarget,
  WORKFLOW_SCHEMA_ADAPTER_VERSION,
} from "./private-workflow-storage";

const runtimeUrl =
  "postgresql://mde_mastra_runtime:fixture@localhost:5432/mde_mastra";

test("storage disabled by default, with no fallback to unrelated database", async () => {
  expect(
    await openPrivateWorkflowStorage({ DATABASE_URL: runtimeUrl }),
  ).toBeUndefined();
  expect(
    await openPrivateWorkflowStorage({ MDE_MASTRA_STORAGE_URL: runtimeUrl }),
  ).toBeUndefined();
});

test("enabled storage fails closed when runtime credentials are absent", async () => {
  await expect(
    openPrivateWorkflowStorage({ MDE_MASTRA_STORAGE_ENABLED: "true" }),
  ).rejects.toThrow("Invalid private Mastra storage connection configuration");
});

test("rejects other databases, role confusion, and connection option overrides", () => {
  for (const url of [
    runtimeUrl.replace("/mde_mastra", "/postgres"),
    runtimeUrl.replace("mde_mastra_runtime", "mde_mastra_owner"),
    `${runtimeUrl}?sslmode=disable`,
    `${runtimeUrl}?options=-c%20search_path=public`,
    "https://example.invalid",
  ]) {
    expect(() =>
      privateWorkflowPool({ MDE_MASTRA_STORAGE_URL: url }, "runtime"),
    ).toThrow("Invalid private Mastra storage connection configuration");
  }
  expect(() =>
    privateWorkflowPool({ MDE_MASTRA_STORAGE_OWNER_URL: runtimeUrl }, "owner"),
  ).toThrow("Invalid private Mastra storage connection configuration");
});

test("idle connection errors have a redacted handler", async () => {
  const pool = privateWorkflowPool(
    { MDE_MASTRA_STORAGE_URL: runtimeUrl },
    "runtime",
  );
  try {
    expect(pool.listenerCount("error")).toBeGreaterThan(0);
    expect(pool.emit("error", new Error("fixture disconnect"))).toBe(true);
  } finally {
    await pool.end();
  }
});

test("claim pool enables TCP keepalive with an explicit initial delay", async () => {
  const pool = privateWorkflowPool(
    { MDE_MASTRA_STORAGE_URL: runtimeUrl },
    "runtime",
  );
  try {
    expect(pool.options.keepAlive).toBe(true);
    expect(pool.options.keepAliveInitialDelayMillis).toBe(10_000);
  } finally {
    await pool.end();
  }
});

test("runtime close runs owner hooks before ending the pool and is idempotent", async () => {
  const events: string[] = [];
  const pool = {
    end: async () => {
      events.push("pool-end");
    },
  } as unknown as Pool;
  const store = composePrivateWorkflowStorage(pool, "runtime");
  store.onClose(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    events.push("stop-cleanup");
  });
  store.onClose(() => {
    events.push("close-authority");
  });
  const closing = store.close();
  expect(() => store.onClose(() => {})).toThrow(
    "Private Mastra storage is already closing",
  );
  await closing;
  await store.close();
  expect(events).toEqual(["stop-cleanup", "close-authority", "pool-end"]);
});

test("a failing shutdown hook is logged and never blocks the pool close", async () => {
  const events: string[] = [];
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };
  const pool = {
    end: async () => {
      events.push("pool-end");
    },
  } as unknown as Pool;
  const store = composePrivateWorkflowStorage(pool, "runtime");
  store.onClose(() => {
    events.push("throwing-hook");
    throw new Error("sensitive-fixture-detail");
  });
  store.onClose(() => {
    events.push("after-hook");
  });
  try {
    await store.close();
  } finally {
    console.warn = originalWarn;
  }
  expect(events).toEqual(["throwing-hook", "after-hook", "pool-end"]);
  expect(warnings).toEqual([["Private Mastra storage shutdown hook failed"]]);
  expect(JSON.stringify(warnings)).not.toContain("sensitive-fixture-detail");
});

test("storage-enabled routes default to actor required outside the native contract", () => {
  for (const path of [
    "/api/workflows",
    "/api/workflows/a/runs/b",
    "/api/stored/workflows",
    "/api/editor/workflow-builder/stream",
    "/api/agent-builder/create-agent/create-run",
    "/api/agents/ask-mde/approve-tool-call",
    "/api/agents/ask-mde/decline-tool-call",
    "/api/agents/ask-mde/resume-stream",
    "/api/agents/ask-mde/send-tool-approval",
    "/api/agents/ask-mde/threads/subscribe",
    "/api/workflows/a/resume",
    "/api/agents/ask-mde/stream/",
    "/api/agents/unknown/stream",
    "/api/unknown",
  ]) {
    expect(isPrivateWorkflowRoute(path, "GET")).toBe(true);
    expect(isPrivateWorkflowRoute(path, "POST")).toBe(true);
  }
  for (const path of [
    "/health",
    "/api/agents",
    "/api/agents/ask-mde",
    "/ask-mde/capabilities",
    "/openbot/capabilities",
  ]) {
    expect(isPrivateWorkflowRoute(path, "GET")).toBe(false);
    // An authenticated POST still reaches the classifier; only GET /health
    // bypasses the service token check in middleware.
    expect(isPrivateWorkflowRoute(path, "POST")).toBe(true);
  }
  for (const path of [
    "/api/agents/ask-mde/stream",
    "/api/agents/openbot/generate",
  ]) {
    expect(isPrivateWorkflowRoute(path, "POST")).toBe(false);
    expect(isPrivateWorkflowRoute(path, "GET")).toBe(true);
    expect(isPrivateWorkflowRoute(path, "DELETE")).toBe(true);
  }
});

test("URL pathname preserves encoded aliases and rejects them", () => {
  for (const path of [
    "/api/%77orkflows/a/resume",
    "/api/agents/ask-mde/%73tream",
    "/api/agents/ask-mde/stream%2F",
  ]) {
    const pathname = new URL(path, "http://localhost").pathname;
    expect(pathname).toBe(path);
    expect(isPrivateWorkflowRoute(pathname, "GET")).toBe(true);
    expect(isPrivateWorkflowRoute(pathname, "POST")).toBe(true);
  }
});

test("private server-to-server contract denies other HTTP methods", () => {
  for (const method of ["OPTIONS", "HEAD", "PUT", "DELETE", "PATCH"]) {
    for (const path of [
      "/health",
      "/api/agents",
      "/api/agents/ask-mde/stream",
      "/api/workflows/a/resume",
    ]) {
      expect(isPrivateWorkflowRoute(path, method)).toBe(true);
    }
  }
});

test("Supabase target is explicit and limited to the new project", async () => {
  const project = "gczueoawsjyockieqqqg";
  expect(APPROVED_SUPABASE_PROJECT).toBe(project);
  const direct = `postgresql://mde_mastra_runtime:fixture@db.${project}.supabase.co:5432/postgres`;
  const session = `postgresql://mde_mastra_runtime.${project}:fixture@aws-0-us-east-1.pooler.supabase.com:5432/postgres`;
  const env = {
    MDE_MASTRA_STORAGE_TARGET: "supabase",
    MDE_MASTRA_STORAGE_URL: direct,
  };
  expect(privateWorkflowTarget({})).toBe("dedicated");
  expect(() =>
    privateWorkflowTarget({ MDE_MASTRA_STORAGE_TARGET: "unknown" }),
  ).toThrow();
  for (const url of [
    direct,
    session,
    direct.replace(":5432", ""),
    session.replace(":5432", ""),
  ]) {
    const pool = privateWorkflowPool(
      { ...env, MDE_MASTRA_STORAGE_URL: url },
      "runtime",
    );
    await pool.end();
  }
  const pinned = privateWorkflowPool(
    { ...env, MDE_MASTRA_STORAGE_URL: direct.replace(":5432", "") },
    "runtime",
  );
  expect(pinned.options.connectionString).toContain(":5432/");
  await pinned.end();
  for (const url of [
    direct.replace(project, "zkwcbyxiwklihegjhuql"),
    direct.replace("supabase.co", "supabase.co.invalid"),
    direct.replace("mde_mastra_runtime", "postgres"),
    direct.replace("mde_mastra_runtime", "mde_mastra_owner"),
    direct.replace("/postgres", "/mde_mastra"),
    session.replace(":5432", ":6543"),
    session.replace(project, "zkwcbyxiwklihegjhuql"),
    `${direct}?sslmode=disable`,
  ]) {
    expect(() =>
      privateWorkflowPool({ ...env, MDE_MASTRA_STORAGE_URL: url }, "runtime"),
    ).toThrow("Invalid private Mastra storage connection configuration");
  }
  expect(() =>
    privateWorkflowPool({ MDE_MASTRA_STORAGE_URL: direct }, "runtime"),
  ).toThrow();
  expect(await openPrivateWorkflowStorage(env)).toBeUndefined();
});

test("review storage compatibility contract on adapter upgrades", async () => {
  const manifest = await Bun.file(
    new URL("../../package.json", import.meta.url),
  ).json();
  expect(manifest.dependencies["@mastra/pg"]).toBe(
    WORKFLOW_SCHEMA_ADAPTER_VERSION,
  );
});
