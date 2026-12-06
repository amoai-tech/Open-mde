import { expect, test } from "bun:test";
import {
  isPrivateWorkflowRoute,
  openPrivateWorkflowStorage,
  privateWorkflowPool,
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
