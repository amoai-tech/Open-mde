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

test("workflow checkpoint routes cannot rely on a shared service token", () => {
  for (const path of [
    "/api/workflows",
    "/api/workflows/a/runs/b",
    "/api/stored/workflows",
    "/api/editor/workflow-builder/stream",
    "/api/%77orkflows/a/resume",
  ]) {
    expect(isPrivateWorkflowRoute(path)).toBe(true);
  }
  for (const path of [
    "/health",
    "/api/agents",
    "/api/agents/ask-mde/stream",
    "/ask-mde/capabilities",
  ]) {
    expect(isPrivateWorkflowRoute(path)).toBe(false);
  }
});
