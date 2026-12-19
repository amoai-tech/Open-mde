/**
 * SAN-1780 candidate for the pinned OpenBot v1.2.14 native Mastra bridge.
 * The published image embeds adapterVersion 2.1.0. Its remote stream sends
 * requestContext["ag-ui"].context, runId and memory.thread. The deployment
 * signs base64url JSON with a context-derived HMAC and a 600000 ms lifetime.
 * Initial-run identity only. It is not registered in the managed runtime;
 * durable replay authorization and private tools are separate integration work.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const MAX_RUN_TTL_MS = 600_000;
/** Signer clock may run ahead of this host by at most this much; receipts must outlive exp + this. */
export const RUN_CLOCK_SKEW_MS = 30_000;
const verifiedRuns = new WeakSet<object>();
const verified: unique symbol = Symbol("mde.verifiedPrivateRun");
export type VerifiedPrivateRun = Readonly<{
  [verified]: true;
  actorId: string;
  botId: string;
  runId: string;
  threadId: string;
  exp: number;
}>;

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
/** The verifier's Bot ID constraints, shared with startup configuration. */
export function isValidBotId(value: unknown): value is string {
  return identifier(value);
}
function singleEntry(entries: unknown[], description: string): string | null {
  const matches = entries
    .map(record)
    .filter((entry) => entry?.description === description);
  return matches.length === 1 && typeof matches[0]?.value === "string"
    ? matches[0].value
    : null;
}

/** Only the scoped 32-byte key belongs in the harness, never the deployment root key. */
export function decodeRunAssertionKey(value: unknown): Buffer | null {
  if (typeof value !== "string" || value.length > 44) return null;
  const key = Buffer.from(value, "base64");
  return key.length === 32 &&
    (key.toString("base64") === value || key.toString("base64url") === value)
    ? key
    : null;
}

function parseSignedAssertion(
  assertion: string,
): { payload: string; offered: Buffer } | null {
  const segments = assertion.split(".");
  if (segments.length !== 2) return null;
  const [payload, signature] = segments;
  if (
    !payload ||
    !signature ||
    !/^[A-Za-z0-9_-]+$/.test(payload) ||
    !/^[A-Za-z0-9_-]{43}$/.test(signature)
  )
    return null;
  const offered = Buffer.from(signature, "base64url");
  if (offered.length !== 32 || offered.toString("base64url") !== signature)
    return null;
  return { payload, offered };
}

function matchesRunKey(
  payload: string,
  offered: Buffer,
  key: Buffer,
  rotation:
    | Readonly<{ previousKey: unknown; previousValidUntil: number }>
    | undefined,
  now: number,
): boolean {
  const matches = (candidate: Buffer) =>
    timingSafeEqual(
      offered,
      createHmac("sha256", candidate).update(payload).digest(),
    );
  if (matches(key)) return true;
  if (!rotation) return false;
  const previous = decodeRunAssertionKey(rotation.previousKey);
  const until = rotation.previousValidUntil;
  // Never accept a previous key indefinitely or beyond one native assertion lifetime.
  if (!previous) return false;
  return (
    Number.isSafeInteger(until) &&
    until > now &&
    until - now <= MAX_RUN_TTL_MS &&
    matches(previous)
  );
}

function parseRunClaims(
  payload: string,
  botId: string,
  thread: string,
  now: number,
): Record<string, unknown> | null {
  let claims: Record<string, unknown> | null;
  try {
    const decoded = Buffer.from(payload, "base64url");
    if (decoded.toString("base64url") !== payload) return null;
    claims = record(JSON.parse(decoded.toString("utf8")));
  } catch {
    return null;
  }
  if (
    !claims ||
    claims.botId !== botId ||
    !identifier(claims.runId) ||
    claims.threadId !== thread ||
    !identifier(claims.actorId) ||
    typeof claims.exp !== "number" ||
    !Number.isSafeInteger(claims.exp) ||
    claims.exp <= now ||
    claims.exp - now > MAX_RUN_TTL_MS + RUN_CLOCK_SKEW_MS ||
    claims.depth !== 0 ||
    record(claims.initiator)?.kind !== "person" ||
    claims.handoff !== undefined
  )
    return null;
  return claims;
}

/** Call only inside authenticated native service transport, with a deployment-owned Bot ID. */
function verifySignedPrivateRun(
  body: unknown,
  scopedKey: unknown,
  expectedBotId: string,
  now = Date.now(),
  // Trusted configuration only. Never populate from the request or model.
  rotation?: Readonly<{ previousKey: unknown; previousValidUntil: number }>,
): VerifiedPrivateRun | null {
  const request = record(body);
  const agUi = record(record(request?.requestContext)?.["ag-ui"]);
  const memory = record(request?.memory);
  const key = decodeRunAssertionKey(scopedKey);
  if (
    !key ||
    !identifier(expectedBotId) ||
    !Number.isFinite(now) ||
    !identifier(request?.runId) ||
    !identifier(memory?.thread) ||
    !Array.isArray(agUi?.context)
  )
    return null;
  const botId = singleEntry(agUi.context, "OpenBot Bot id");
  const assertion = singleEntry(agUi.context, "OpenBot signed run assertion");
  if (botId !== expectedBotId || !assertion || assertion.length > 8192)
    return null;
  const signed = parseSignedAssertion(assertion);
  if (!signed) return null;
  if (!matchesRunKey(signed.payload, signed.offered, key, rotation, now))
    return null;
  const claims = parseRunClaims(signed.payload, botId, memory.thread, now);
  if (!claims) return null;
  const run = Object.freeze({
    [verified]: true,
    actorId: claims.actorId,
    botId,
    runId: claims.runId,
    threadId: memory.thread,
    exp: claims.exp,
  }) as VerifiedPrivateRun;
  verifiedRuns.add(run);
  return run;
}

/** A new stream must match the run id in its signed assertion. */
export function verifyPrivateRun(
  body: unknown,
  scopedKey: unknown,
  expectedBotId: string,
  now = Date.now(),
  rotation?: Readonly<{ previousKey: unknown; previousValidUntil: number }>,
): VerifiedPrivateRun | null {
  const run = verifySignedPrivateRun(
    body,
    scopedKey,
    expectedBotId,
    now,
    rotation,
  );
  return run && record(body)?.runId === run.runId ? run : null;
}

export function isCurrentPrivateRun(
  run: unknown,
  now = Date.now(),
): run is VerifiedPrivateRun {
  return (
    !!run &&
    typeof run === "object" &&
    verifiedRuns.has(run) &&
    Number.isFinite(now) &&
    (run as VerifiedPrivateRun).exp > now
  );
}
