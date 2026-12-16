/**
 * Bounded cleanup of spent run receipts, run in-process by the restricted storage role.
 *
 * A receipt only has to outlive its assertion: a claimed assertion expires at most
 * MAX_RUN_TTL_MS + RUN_CLOCK_SKEW_MS (630 s) after it is claimed, plus RUN_CLOCK_SKEW_MS of grace
 * (660 s). Rows older than RECEIPT_RETENTION_MS (900 s) are therefore past any possible replay.
 * Assumption: the claiming replica, the database and a replaying replica agree on the time within
 * 900 - 660 = 240 s (NTP keeps them within milliseconds); a replica more than 240 s behind could
 * still see a deleted receipt's assertion as unexpired.
 * Only the receipt and refusal workflows are touched, never another Mastra checkpoint. Each statement
 * deletes at most PRUNE_BATCH rows; a pass repeats while batches come back full, for at most
 * PRUNE_BUDGET_MS, then waits for the next interval. The budget is checked between statements, so
 * the last in-flight batch can finish after it (bounded by the pool's 15 s statement_timeout).
 * Capacity: up to MAX_BATCHES * PRUNE_BATCH = 10 000 rows per 5 minutes (about 33 signed requests
 * per second sustained). Stop clears the timer, starts no further batch and waits at most
 * PRUNE_STOP_WAIT_MS for an in-flight pass.
 */
import { PRIVATE_RUN_RECEIPT_WORKFLOWS } from "./private-run-authority";
import { WORKFLOW_SCHEMA } from "./private-workflow-storage";

export const RECEIPT_RETENTION_MS = 900_000;
export const PRUNE_BATCH = 500;
const MAX_BATCHES = 20;
const PRUNE_BUDGET_MS = 30_000;
const INTERVAL_MS = 300_000;
const PRUNE_STOP_WAIT_MS = 5_000;

type Queryable = {
  // eslint-disable-next-line no-unused-vars -- interface signature names the driver contract
  query(text: string, values: unknown[]): Promise<{ rowCount: number | null }>;
};

/** Deletes expired receipts in bounded batches; returns how many. Never throws. */
export async function pruneExpiredReceipts(
  pool: Queryable,
  retentionMs: number = RECEIPT_RETENTION_MS,
  shouldContinue: () => boolean = () => true,
): Promise<number> {
  const deadline = Date.now() + PRUNE_BUDGET_MS;
  let total = 0;
  try {
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      if (!shouldContinue()) break;
      const removed = await pruneBatch(pool, retentionMs);
      total += removed;
      if (removed < PRUNE_BATCH || Date.now() > deadline) break;
    }
  } catch {
    console.warn("Private run receipt cleanup unavailable");
  }
  return total;
}

async function pruneBatch(pool: Queryable, retentionMs: number) {
  const table = `"${WORKFLOW_SCHEMA}"."mastra_workflow_snapshot"`;
  const result = await pool.query(
    `delete from ${table} where ctid in (
       select ctid from ${table}
       where workflow_name = any($1::text[])
         and "createdAtZ" < now() - make_interval(secs => $2::double precision)
       order by "createdAtZ" limit $3)`,
    [PRIVATE_RUN_RECEIPT_WORKFLOWS, retentionMs / 1000, PRUNE_BATCH],
  );
  return result.rowCount ?? 0;
}

/**
 * Start the periodic cleanup; the timer never keeps the process alive and passes never overlap.
 * The returned stop function clears the timer and waits (bounded) for an in-flight pass.
 */
export function startReceiptCleanup(
  pool: Queryable,
  intervalMs: number = INTERVAL_MS,
): () => Promise<void> {
  let stopped = false;
  let current: Promise<number> | undefined;
  const timer = setInterval(() => {
    if (stopped || current) return;
    current = pruneExpiredReceipts(pool, RECEIPT_RETENTION_MS, () => !stopped)
      .catch(() => 0)
      .finally(() => {
        current = undefined;
      });
  }, intervalMs);
  timer.unref();
  return async () => {
    stopped = true;
    clearInterval(timer);
    const pass = current;
    if (!pass) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        pass.then(() => undefined),
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, PRUNE_STOP_WAIT_MS);
          wait = timer;
          timer.unref();
        }),
      ]);
    } finally {
      if (wait) clearTimeout(wait);
    }
  };
}
