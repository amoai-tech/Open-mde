import {
  composePrivateWorkflowStorage,
  privateWorkflowPool,
  verifyPrivateWorkflowOwner,
} from "../src/mastra/private-workflow-storage";

// Run explicitly as the migration owner, never in service startup.
const pool = privateWorkflowPool(process.env, "owner");
try {
  await verifyPrivateWorkflowOwner(pool);
  await composePrivateWorkflowStorage(pool, "owner").init();
  console.log("Private workflow schema initialized");
} catch {
  console.error("Private workflow initialization failed (details withheld)");
  process.exitCode = 1;
} finally {
  await pool.end();
}
