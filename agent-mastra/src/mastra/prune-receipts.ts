/**
 * Bounded cleanup of spent run receipts, run in-process by the restricted storage role.
 *
 * A receipt only has to outlive its assertion: a claimed assertion expires at most
 * MAX_RUN_TTL_MS + RUN_CLOCK_SKEW_MS (630 s) after it is claimed, plus RUN_CLOCK_SKEW_MS of grace
 * (660 s). Rows older than RECEIPT_RETENTION_MS (900 s) are therefore past any possible replay.
 * Only the receipt and refusal workflows are touched, never another Mastra checkpoint, and each
 * pass deletes at most BATCH rows, so cleanup cannot lock the table or reopen a replay.
 */
import { PRIVATE_RUN_RECEIPT_WORKFLOWS } from "./private-run-authority";
import { WORKFLOW_SCHEMA } from "./private-workflow-storage";

export const RECEIPT_RETENTION_MS = 900_000;
export const PRUNE_BATCH = 500;
const INTERVAL_MS = 600_000;

type Queryable = {
  query(text: string, values: unknown[]): Promise<{ rowCount: number | null }>;
};

/** Deletes one bounded batch of expired receipts; returns how many. Never throws. */
export async function pruneExpiredReceipts(
  pool: Queryable,
  retentionMs: number = RECEIPT_RETENTION_MS,
): Promise<number> {
  try {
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
  } catch {
    console.warn("Private run receipt cleanup unavailable");
    return 0;
  }
}

/** Start the periodic cleanup; the timer never keeps the process alive. */
export function startReceiptCleanup(pool: Queryable): () => void {
  const timer = setInterval(() => void pruneExpiredReceipts(pool), INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
