/**
 * Candidate native private-run authorization (SAN-1780/SAN-1782).
 * Reuse the existing restricted Mastra workflow snapshot domain for immutable
 * authorization receipts. No business schema/role changes or extra runtime.
 * A signed identity is NOT authority until the durable claim succeeds.
 * Do not register private customer tools until actual OpenBot transport is proven.
 */

import { createHash } from "node:crypto";
import type { WorkflowsStorage } from "@mastra/core/storage";
import type { WorkflowRunState } from "@mastra/core/workflows";
import { RentalError } from "../../../examples/mde/rentals/db";
import {
  type RequestViewingInput,
  RequestViewingInputSchema,
} from "../../../examples/mde/rentals/tools";
import {
  isCurrentPrivateRun,
  type VerifiedPrivateRun,
  verifyPrivateResumeIdentity,
  verifyPrivateRun,
} from "./verify-run";

type Store = Pick<
  WorkflowsStorage,
  | "supportsGuardedSnapshotWrites"
  | "persistWorkflowSnapshot"
  | "loadWorkflowSnapshot"
>;

export type PrivateRunConfig = Readonly<{
  scopedKey: string;
  botId: string;
  rotation?: Readonly<{ previousKey: unknown; previousValidUntil: number }>;
}>;

const RUN_WORKFLOW = "mde-native-private-run-v1";
const APPROVAL_WORKFLOW = "mde-native-viewing-consent-v1";
const authorized = new WeakMap<object, number>();
declare const granted: unique symbol;
export type AuthorizedPrivateRun = VerifiedPrivateRun & {
  readonly [granted]: true;
};

type PendingViewing = Readonly<{
  toolCallId: string;
  input: Readonly<RequestViewingInput>;
}>;
export type AuthorizedViewingResume = Readonly<{
  run: AuthorizedPrivateRun;
  snapshotRunId: string;
  decision: boolean;
  expiresAt: number;
  viewing: PendingViewing;
}>;
const authorizedResumes = new WeakSet<object>();

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function identifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 256 &&
    value.trim() === value
  );
}

function hash(values: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(values)).digest("hex");
}
function owner(run: VerifiedPrivateRun): string {
  return hash([run.botId, run.actorId, run.threadId]);
}
function runKey(botId: string, runId: string): string {
  return hash([botId, runId]);
}

function viewingHash(input: Readonly<RequestViewingInput>): string {
  return hash([
    input.listingId,
    input.scheduledAt,
    input.renterNotes || null,
    input.requestKey,
  ]);
}

/** Guarded insert with an empty expected-status set: insert once, never overwrite.
 * Verified against the installed WorkflowsPG ON CONFLICT ... WHERE status=ANY().
 * Persist hashes and expiry only; never persist a signing key or actor token here.
 */
async function insertReceipt(
  store: Store,
  workflowName: string,
  id: string,
  value: Record<string, string>,
  now: number,
): Promise<boolean> {
  if (!store.supportsGuardedSnapshotWrites())
    throw new RentalError("CONFIGURATION");
  const snapshot: WorkflowRunState = {
    runId: id,
    status: "success",
    value,
    context: {},
    serializedStepGraph: [],
    activePaths: [],
    activeStepsPath: {},
    suspendedPaths: {},
    resumeLabels: {},
    waitingPaths: {},
    timestamp: now,
  };
  try {
    return (
      (await store.persistWorkflowSnapshot({
        workflowName,
        runId: id,
        snapshot,
        expectedStatus: [],
      })) === true
    );
  } catch {
    throw new RentalError("UNAVAILABLE");
  }
}

async function load(store: Store, workflowName: string, id: string) {
  try {
    return await store.loadWorkflowSnapshot({
      workflowName,
      runId: id,
      ...(workflowName === "agentic-loop"
        ? {}
        : { storageVersion: 1 as const }),
    });
  } catch {
    throw new RentalError("UNAVAILABLE");
  }
}

function grant(
  run: VerifiedPrivateRun,
  expiresAt = run.exp,
): AuthorizedPrivateRun {
  authorized.set(run, expiresAt);
  return run as AuthorizedPrivateRun;
}
export function isCurrentAuthorizedRun(
  value: unknown,
  now = Date.now(),
): value is AuthorizedPrivateRun {
  return isCurrentPrivateRun(value, now) && (authorized.get(value) ?? 0) > now;
}

/** Effective authority lifetime, including the original suspended run's bound. */
export function authorizedRunExpiresAt(
  run: AuthorizedPrivateRun,
): number | null {
  return authorized.get(run) ?? null;
}

/** Claim only once across replicas and restarts. No in-memory replay cache. */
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
  const claimed = await insertReceipt(
    store,
    RUN_WORKFLOW,
    runKey(run.botId, run.runId),
    { phase: "initial", owner: owner(run), expires: String(run.exp) },
    now,
  );
  return claimed && isCurrentPrivateRun(run, clock()) ? grant(run) : null;
}

/** Extract only the actual pending viewing call from the pinned Core 1.87.0 snapshot.
 * The snapshot is loaded from the private store, never supplied by the client.
 */
function pendingViewing(
  snapshot: unknown,
  snapshotRunId: string,
  toolCallId: string,
): PendingViewing | null {
  const state = record(snapshot);
  if (state?.status !== "suspended" || state.runId !== snapshotRunId)
    return null;
  // An absent tool call is an ordinary denial. A malformed persisted label or
  // context is a compatibility/configuration failure, not bad user input.
  // No snapshot data, IDs or raw errors are exposed.
  const labels = record(state.resumeLabels);
  if (!labels) throw new RentalError("CONFIGURATION");
  if (!Object.hasOwn(labels, toolCallId)) return null;
  const label = record(labels[toolCallId]);
  const context = record(state.context);
  if (!identifier(label?.stepId) || !context)
    throw new RentalError("CONFIGURATION");
  const step = record(context[label.stepId]);
  if (!step) throw new RentalError("CONFIGURATION");
  if (step.status !== "suspended") return null;
  const suspension = record(step.suspendPayload);
  if (!suspension) return null;
  // Other suspended tools/workflows remain ordinary denials.
  if (suspension.__agentId !== "ask-mde") return null;
  const pending = record(suspension.requireToolApproval);
  if (
    pending?.toolName !== "requestViewing" ||
    pending.toolCallId !== toolCallId
  )
    return null;
  const input = RequestViewingInputSchema.safeParse(pending.args);
  // Invalid proposed tool arguments are not deployment drift. Deny without writing.
  if (!input.success) return null;
  return Object.freeze({ toolCallId, input: Object.freeze(input.data) });
}

/**
 * Accept only a fresh signed person, matching the original persisted owner,
 * a real pending native viewing approval, and a strictly typed decision.
 * The original and continuation run IDs are independent. A continuation run
 * is consumed once; its decision is immutable for the original tool call.
 * Same-decision recovery under a fresh native run is allowed while the native
 * snapshot remains pending. Mastra owns resume CAS; the business RPC owns
 * atomic same-key receipt replay.
 */
export async function authorizeViewingResume(
  store: Store,
  body: unknown,
  config: PrivateRunConfig,
  clock: () => number = Date.now,
): Promise<AuthorizedViewingResume | null> {
  const now = clock();
  const request = record(body);
  const snapshotRunId = request?.runId;
  const toolCallId = request?.toolCallId;
  const decision = record(request?.resumeData);
  if (
    !identifier(snapshotRunId) ||
    !identifier(toolCallId) ||
    typeof decision?.approved !== "boolean" ||
    Object.keys(decision).length !== 1
  )
    return null;
  const run = verifyPrivateResumeIdentity(
    body,
    config.scopedKey,
    config.botId,
    now,
    config.rotation,
  );
  if (!run) return null;
  const original = await load(
    store,
    RUN_WORKFLOW,
    runKey(run.botId, snapshotRunId),
  );
  if (
    original?.status !== "success" ||
    original.value?.phase !== "initial" ||
    original.value?.owner !== owner(run)
  )
    return null;
  const rawExpiry = original.value?.expires;
  if (typeof rawExpiry !== "string" || !/^[0-9]{1,16}$/.test(rawExpiry))
    return null;
  const originalExpiry = Number(rawExpiry);
  if (!Number.isSafeInteger(originalExpiry) || originalExpiry <= now)
    return null;
  const expiresAt = Math.min(originalExpiry, run.exp);
  const snapshot = await load(store, "agentic-loop", snapshotRunId);
  const viewing = pendingViewing(snapshot, snapshotRunId, toolCallId);
  if (!viewing || !isCurrentPrivateRun(run, clock()) || expiresAt <= clock())
    return null;
  const payloadHash = viewingHash(viewing.input);
  const scope = hash([
    owner(run),
    snapshotRunId,
    toolCallId,
    payloadHash,
    decision.approved,
  ]);
  const claim = await insertReceipt(
    store,
    RUN_WORKFLOW,
    runKey(run.botId, run.runId),
    { phase: "resume", owner: owner(run), scope, expires: String(run.exp) },
    now,
  );
  if (!claim || !isCurrentPrivateRun(run, clock()) || expiresAt <= clock())
    return null;
  const approvalId = hash([run.botId, snapshotRunId, toolCallId]);
  const firstDecision = await insertReceipt(
    store,
    APPROVAL_WORKFLOW,
    approvalId,
    { scope, decision: String(decision.approved), payloadHash },
    now,
  );
  if (!firstDecision) {
    const existing = await load(store, APPROVAL_WORKFLOW, approvalId);
    if (existing?.status !== "success" || existing.value?.scope !== scope)
      return null;
  }
  const completedAt = clock();
  if (!isCurrentPrivateRun(run, completedAt) || expiresAt <= completedAt)
    return null;
  const result = Object.freeze({
    run: grant(run, expiresAt),
    snapshotRunId,
    decision: decision.approved,
    expiresAt,
    viewing,
  });
  authorizedResumes.add(result);
  return result;
}

/** A resume must be genuine, approved, current and bound to the pending tool. */
export function isCurrentViewingResume(
  resume: AuthorizedViewingResume | null,
  toolCallId: string | undefined,
  now = Date.now(),
): resume is AuthorizedViewingResume {
  return (
    !!resume &&
    authorizedResumes.has(resume) &&
    resume.decision &&
    isCurrentAuthorizedRun(resume.run, now) &&
    resume.expiresAt > now &&
    toolCallId === resume.viewing.toolCallId
  );
}

/** Payload comparison only; the actor module owns token issuance and consent. */
export function matchesAuthorizedViewing(
  resume: AuthorizedViewingResume | null,
  toolCallId: string | undefined,
  operation: Readonly<RequestViewingInput>,
): boolean {
  return (
    isCurrentViewingResume(resume, toolCallId) &&
    viewingHash(operation) === viewingHash(resume.viewing.input)
  );
}
