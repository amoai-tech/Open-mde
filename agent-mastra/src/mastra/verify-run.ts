/**
 * Verify OpenBot's signed run assertion with the scoped key only.
 *
 * The deployment signs `<base64url payload>.<base64url HMAC>` where the HMAC key is
 * `HMAC-SHA256(KEY_ENCRYPTION_KEY, "openbot:agent-run")`. The harness never receives the root
 * key; an operator derives that one context key and supplies it as `MDE_RUN_ASSERTION_KEY`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const CONTEXT = "openbot:agent-run";

export type RunAssertion = {
  botId: string;
  actorId: string;
  runId: string;
  threadId?: string;
  exp: number;
  depth: number;
  initiator?: { kind: string };
};

export type VerifyRunOptions = {
  /** The Bot this harness serves; an assertion for another Bot is refused. */
  expectedBotId?: string;
  /** The thread the request names; a mismatch is refused. */
  expectedThreadId?: string;
  /** The longest lifetime accepted from `exp - now`. */
  maxTtlMs?: number;
  /** Only a person may start a customer action. */
  requirePerson?: boolean;
  now?: number;
};

/** The scoped key: HMAC(root, "openbot:agent-run"), with no access to the root itself. */
export function deriveRunAssertionKey(root: string | Buffer): Buffer {
  return createHmac("sha256", root).update(CONTEXT).digest();
}

function signature(payload: string, derived: Buffer): string {
  return createHmac("sha256", derived).update(payload).digest("base64url");
}

export function verifyRunAssertion(
  assertion: unknown,
  derived: Buffer,
  options: VerifyRunOptions = {},
): RunAssertion | null {
  if (
    typeof assertion !== "string" ||
    assertion.length === 0 ||
    !Buffer.isBuffer(derived) ||
    derived.length !== 32
  ) {
    return null;
  }
  const split = assertion.lastIndexOf(".");
  if (split <= 0) return null;
  const payload = assertion.slice(0, split);
  const expected = Buffer.from(`${payload}.${signature(payload, derived)}`);
  const offered = Buffer.from(assertion);
  if (
    offered.length !== expected.length ||
    !timingSafeEqual(offered, expected)
  ) {
    return null;
  }

  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof claims !== "object" || claims === null || Array.isArray(claims)) {
    return null;
  }
  const now = options.now ?? Date.now();
  if (
    typeof claims.botId !== "string" ||
    claims.botId.trim() === "" ||
    typeof claims.actorId !== "string" ||
    claims.actorId.trim() === "" ||
    typeof claims.runId !== "string" ||
    claims.runId.trim() === "" ||
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp) ||
    claims.exp <= now
  ) {
    return null;
  }
  if (
    claims.depth !== undefined &&
    (typeof claims.depth !== "number" ||
      !Number.isInteger(claims.depth) ||
      claims.depth < 0)
  ) {
    return null;
  }
  if (options.expectedBotId && claims.botId !== options.expectedBotId) {
    return null;
  }
  if (options.expectedThreadId) {
    if (
      typeof claims.threadId !== "string" ||
      claims.threadId.trim() === "" ||
      claims.threadId !== options.expectedThreadId
    ) {
      return null;
    }
  }
  if (
    options.requirePerson &&
    (typeof claims.threadId !== "string" || claims.threadId.trim() === "")
  ) {
    return null;
  }
  if (options.maxTtlMs !== undefined && claims.exp - now > options.maxTtlMs) {
    return null;
  }
  const initiator =
    claims.initiator &&
    typeof claims.initiator === "object" &&
    "kind" in claims.initiator &&
    typeof claims.initiator.kind === "string"
      ? { kind: claims.initiator.kind }
      : undefined;
  if (options.requirePerson && initiator?.kind !== "person") {
    return null;
  }
  return {
    botId: claims.botId,
    actorId: claims.actorId,
    runId: claims.runId,
    ...(typeof claims.threadId === "string" && claims.threadId
      ? { threadId: claims.threadId }
      : {}),
    exp: claims.exp,
    depth: typeof claims.depth === "number" ? claims.depth : 0,
    ...(initiator ? { initiator } : {}),
  };
}
