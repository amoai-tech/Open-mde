// Synthetic replay probe for the existing runner-owned disposable PostgreSQL.
// Never accept a hosted database, production identity or externally supplied key.
import { authorizeInitialPrivateRun } from "../src/mastra/private-run-authority";
import {
  fixtureRunConfig,
  fixtureSignedRun,
} from "../src/mastra/private-run-fixture";
import { openPrivateWorkflowStorage } from "../src/mastra/private-workflow-storage";

const name = process.env.MDE_QA_PRIVATE_RUN_CONTAINER ?? "";
const expiry = Number(process.env.MDE_QA_PRIVATE_RUN_EXP);
let url: URL;
try {
  url = new URL(process.env.MDE_MASTRA_STORAGE_URL ?? "");
} catch {
  throw new Error("Disposable private-run probe target rejected");
}
if (
  !/^mde-mastra-storage-qa-\d+-\d+$/.test(name) ||
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  url.hostname !== "127.0.0.1" ||
  !url.port ||
  url.pathname !== "/mde_mastra" ||
  url.username !== "mde_mastra_runtime" ||
  url.search ||
  url.hash ||
  process.env.MDE_MASTRA_STORAGE_TARGET !== "dedicated" ||
  !Number.isSafeInteger(expiry) ||
  expiry <= Date.now() ||
  expiry - Date.now() > 600_000
) {
  throw new Error("Disposable private-run probe target rejected");
}
// Optional barrier so concurrent probes claim at the same instant, not merely both start.
const start = process.env.MDE_QA_PRIVATE_RUN_START
  ? Number(process.env.MDE_QA_PRIVATE_RUN_START)
  : 0;
if (
  start &&
  (!Number.isSafeInteger(start) || Math.abs(start - Date.now()) > 30_000)
) {
  throw new Error("Disposable private-run probe target rejected");
}
const port = Bun.spawnSync(["docker", "port", name, "5432/tcp"]);
if (
  port.exitCode !== 0 ||
  port.stdout.toString().trim() !== `127.0.0.1:${url.port}`
) {
  throw new Error("Disposable runner port mismatch");
}

const opened = await openPrivateWorkflowStorage();
if (!opened) throw new Error("Disposable private storage unavailable");
try {
  const store = await opened.storage.getStore("workflows");
  if (!store) throw new Error("Missing disposable workflow domain");
  const body = fixtureSignedRun(
    "synthetic-replay-probe",
    undefined,
    undefined,
    expiry,
  );
  if (start) {
    // A probe that finishes initialization after the shared instant would race sequentially.
    // Reject that run instead of reporting concurrency it did not exercise.
    const remaining = start - Date.now();
    if (remaining <= 0) throw new Error("Disposable race barrier missed");
    await Bun.sleep(remaining);
  }
  const granted = await authorizeInitialPrivateRun(
    store,
    body,
    fixtureRunConfig,
  );
  console.log(granted ? "GRANTED" : "DENIED");
} finally {
  await opened.storage.close();
}
