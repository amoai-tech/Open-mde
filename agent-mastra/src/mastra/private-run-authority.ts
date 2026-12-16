/** Initial-run authorization only. A verified signature is not yet authority. */
import { createHash } from "node:crypto";
import type { WorkflowsStorage } from "@mastra/core/storage";
import type { WorkflowRunState } from "@mastra/core/workflows";
import {
  isCurrentPrivateRun,
  type VerifiedPrivateRun,
  verifyPrivateRun,
} from "./verify-run";

type Store = Pick<
  WorkflowsStorage,
  "supportsGuardedSnapshotWrites" | "persistWorkflowSnapshot"
>;

export type PrivateRunConfig = Readonly<{
  scopedKey: string;
  botId: string;
  rotation?: Readonly<{ previousKey: unknown; previousValidUntil: number }>;
}>;

export class PrivateRunAuthorityError extends Error {
  constructor(readonly code: "CONFIGURATION" | "UNAVAILABLE") {
    super(
      code === "CONFIGURATION"
        ? "Private run storage configuration rejected"
        : "Private run storage unavailable",
    );
    this.name = "PrivateRunAuthorityError";
  }
}

const RUN_WORKFLOW = "mde-native-private-run-v1";
const REFUSAL_WORKFLOW = "mde-native-private-refusal-v1";
export type PrivateRunRefusalCategory = "claim_denied" | "claim_timeout";
/** The only workflows the receipt cleanup may delete from; never another checkpoint. */
export const PRIVATE_RUN_RECEIPT_WORKFLOWS: readonly string[] = [
  RUN_WORKFLOW,
  REFUSAL_WORKFLOW,
];
const authorized = new WeakSet<object>();
declare const granted: unique symbol;
/**
 * Minted only by authorizeInitialPrivateRun. isCurrentAuthorizedRun checks it by object identity
 * in a WeakSet, so callers must pass the same object they were given; spreading, cloning or
 * serializing it is intentionally rejected as unverified, even when the fields match.
 */
export type AuthorizedPrivateRun = VerifiedPrivateRun & {
  readonly [granted]: true;
};

function hash(values: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(values)).digest("hex");
}

function privateRunSnapshot(
  runId: string,
  status: "success" | "failed",
  value: Record<string, unknown>,
  timestamp: number,
): WorkflowRunState {
  return {
    runId,
    status,
    value,
    context: {},
    serializedStepGraph: [],
    activePaths: [],
    activeStepsPath: {},
    suspendedPaths: {},
    resumeLabels: {},
    waitingPaths: {},
    timestamp,
  };
}

export function isCurrentAuthorizedRun(
  value: unknown,
  now = Date.now(),
): value is AuthorizedPrivateRun {
  return isCurrentPrivateRun(value, now) && authorized.has(value);
}

/**
 * Claim the initial signed run exactly once using the adapter's guarded insert.
 * The caller must already authenticate native service transport. Never use an
 * in-memory store in the customer runtime; receipts must survive all replicas
 * and restarts. Keep each receipt until its `expires` plus RUN_CLOCK_SKEW_MS; prune-receipts.ts
 * deletes only rows older than that bound, so cleanup can never reopen a replay.
 */
export async function authorizeInitialPrivateRun(
  store: Store,
  body: unknown,
  config: PrivateRunConfig,
  clock: () => number = Date.now,
): Promise<AuthorizedPrivateRun | null> {
  const now = clock();
  const run = verifyPrivateRun(
    body,
    config.scopedKey,
    config.botId,
    now,
    config.rotation,
  );
  if (!run) return null;
  if (!store.supportsGuardedSnapshotWrites())
    throw new PrivateRunAuthorityError("CONFIGURATION");

  const id = hash([run.botId, run.runId]);
  const snapshot = privateRunSnapshot(
    id,
    "success",
    {
      phase: "initial",
      owner: hash([run.botId, run.actorId, run.threadId]),
      expires: String(run.exp),
    },
    now,
  );
  let claimed: boolean;
  try {
    // PG 1.40.1 inserts a new row, but its ON CONFLICT status = ANY(empty)
    // cannot overwrite any existing receipt.
    claimed =
      (await store.persistWorkflowSnapshot({
        workflowName: RUN_WORKFLOW,
        runId: id,
        snapshot,
        expectedStatus: [],
      })) === true;
  } catch (error) {
    // Invalid snapshot shapes and similar programming errors are not storage outages. Surface
    // them with a fixed diagnostic; the native boundary still turns every failure into no authority.
    if (error instanceof TypeError || error instanceof RangeError) {
      console.warn("Private run claim failed unexpectedly");
      throw error;
    }
    throw new PrivateRunAuthorityError("UNAVAILABLE");
  }
  if (!claimed || !isCurrentPrivateRun(run, clock())) return null;
  authorized.add(run);
  return run as AuthorizedPrivateRun;
}

/**
 * Best-effort audit row for a signed request refused at the claim stage (already spent or timed
 * out). Insert-only and keyed by (bot, run, category), so a flood of copies of one request writes
 * one row per category. It never changes the refusal and never throws; the row holds a fixed
 * category and unsalted hashes of the actor and thread, not plain identifiers. A failed write logs
 * one fixed line.
 */
export function recordPrivateRunRefusal(
  store: Store,
  run: VerifiedPrivateRun,
  category: PrivateRunRefusalCategory,
  clock: () => number = Date.now,
): Promise<boolean> {
  try {
    if (!store.supportsGuardedSnapshotWrites()) return Promise.resolve(false);
    const id = hash([run.botId, run.runId, category]);
    return store
      .persistWorkflowSnapshot({
        workflowName: REFUSAL_WORKFLOW,
        runId: id,
        snapshot: privateRunSnapshot(
          id,
          "failed",
          {
            category,
            owner: hash([run.botId, run.actorId, run.threadId]),
            expires: String(run.exp),
          },
          clock(),
        ),
        expectedStatus: [],
      })
      .then((claimed) => claimed === true)
      .catch(() => {
        console.warn("Private run refusal audit unavailable");
        return false;
      });
  } catch {
    console.warn("Private run refusal audit unavailable");
    return Promise.resolve(false);
  }
}

const REFUSAL_AUDIT_CONCURRENCY = 2;
const REFUSAL_AUDIT_QUEUE_LIMIT = 32;
let refusalAuditsActive = 0;
const refusalAuditQueue: Array<() => Promise<boolean>> = [];
const refusalAuditWaiters: Array<() => void> = [];

function resolveRefusalAuditWaiters(): void {
  if (refusalAuditsActive > 0 || refusalAuditQueue.length > 0) return;
  for (const resolve of refusalAuditWaiters.splice(0)) resolve();
}

function drainRefusalAudits(): void {
  while (
    refusalAuditsActive < REFUSAL_AUDIT_CONCURRENCY &&
    refusalAuditQueue.length > 0
  ) {
    const task = refusalAuditQueue.shift();
    if (!task) break;
    refusalAuditsActive += 1;
    void task()
      .catch(() => {
        console.warn("Private run refusal audit unavailable");
        return false;
      })
      .finally(() => {
        refusalAuditsActive -= 1;
        drainRefusalAudits();
        resolveRefusalAuditWaiters();
      });
  }
  resolveRefusalAuditWaiters();
}

/**
 * Queue a best-effort refusal audit without awaiting it. At most two writes run at once and the
 * queue is bounded; later audits are dropped with one fixed warning rather than growing without
 * limit. The queue is process-wide and shared across bots, so a flood from one bot can delay or
 * drop another's audit. That is acceptable because this row is only a breadcrumb; the durable
 * authorization claim, not this audit, enforces safety.
 */
export function schedulePrivateRunRefusal(
  store: Store,
  run: VerifiedPrivateRun,
  category: PrivateRunRefusalCategory,
  clock: () => number = Date.now,
): boolean {
  try {
    if (refusalAuditQueue.length >= REFUSAL_AUDIT_QUEUE_LIMIT) {
      console.warn("Private run refusal audit queue full");
      return false;
    }
    refusalAuditQueue.push(() =>
      recordPrivateRunRefusal(store, run, category, clock),
    );
    drainRefusalAudits();
    return true;
  } catch {
    console.warn("Private run refusal audit unavailable");
    return false;
  }
}

/** Resolves when the refusal audit queue and in-flight audits are both idle, including audits queued while waiting. */
export function waitForPrivateRunRefusalAudits(): Promise<void> {
  if (refusalAuditsActive === 0 && refusalAuditQueue.length === 0)
    return Promise.resolve();
  return new Promise((resolve) => refusalAuditWaiters.push(resolve));
}
