// Synthetic cleanup probe for the runner-owned disposable PostgreSQL, run as the restricted runtime
// role. Never accept a hosted database or production identity.

import { openPrivateWorkflowStorage } from "../src/mastra/private-workflow-storage";
import { pruneExpiredReceipts } from "../src/mastra/prune-receipts";

const name = process.env.MDE_QA_PRIVATE_RUN_CONTAINER ?? "";
let url: URL;
try {
  url = new URL(process.env.MDE_MASTRA_STORAGE_URL ?? "");
} catch {
  throw new Error("Disposable prune probe target rejected");
}
if (
  !/^mde-mastra-storage-qa-\d+-\d+$/.test(name) ||
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  !url.port ||
  url.search ||
  url.hash ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mde_mastra" ||
  url.username !== "mde_mastra_runtime" ||
  process.env.MDE_MASTRA_STORAGE_TARGET !== "dedicated"
) {
  throw new Error("Disposable prune probe target rejected");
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
  console.log(`PRUNED ${await pruneExpiredReceipts(opened.pool)}`);
} finally {
  await opened.storage.close();
}
