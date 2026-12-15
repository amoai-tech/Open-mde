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
const authorized = new WeakSet<object>();
declare const granted: unique symbol;
export type AuthorizedPrivateRun = VerifiedPrivateRun & {
  readonly [granted]: true;
};

function hash(values: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(values)).digest("hex");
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
 * and restarts. Keep each receipt until its `expires` plus RUN_CLOCK_SKEW_MS; pruning older
 * rows is a storage-owner job (SAN-1807), not done here, so a pruner can never reopen a replay.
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
  const snapshot: WorkflowRunState = {
    runId: id,
    status: "success",
    value: {
      phase: "initial",
      owner: hash([run.botId, run.actorId, run.threadId]),
      expires: String(run.exp),
    },
    context: {},
    serializedStepGraph: [],
    activePaths: [],
    activeStepsPath: {},
    suspendedPaths: {},
    resumeLabels: {},
    waitingPaths: {},
    timestamp: now,
  };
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
  } catch {
    throw new PrivateRunAuthorityError("UNAVAILABLE");
  }
  if (claimed !== true || !isCurrentPrivateRun(run, clock())) return null;
  authorized.add(run);
  return run as AuthorizedPrivateRun;
}
