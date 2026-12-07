/**
 * Verify OpenBot's signed run assertion, the contract the deployment itself uses.
 *
 * The assertion is `<base64url payload>.<base64url HMAC-SHA256>`; the HMAC key is
 * `HMAC-SHA256(key = KEY_ENCRYPTION_KEY, data = "openbot:agent-run")` and the signature covers the
 * payload segment exactly. The payload carries `botId`, `actorId`, `runId`, `threadId`, `depth`,
 * `initiator` and an epoch-millisecond `exp`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type RunAssertion = {
  botId: string;
  actorId: string;
  runId: string;
  threadId?: string;
  exp: number;
  depth: number;
};

const CONTEXT = "openbot:agent-run";

export type VerifyRunOptions = {
  /** The Bot this harness serves; an assertion for another Bot is refused. */
  expectedBotId?: string;
  /** The longest lifetime accepted from `exp - now`; a far-future token is refused. */
  maxTtlMs?: number;
};

function keyCandidates(key: string): (string | Buffer)[] {
  const candidates: (string | Buffer)[] = [key];
  try {
    const decoded = Buffer.from(key, "base64");
    if (decoded.length === 32) candidates.push(decoded);
  } catch {}
  return candidates;
}

function sign(payload: string, key: string | Buffer): string {
  const derived = createHmac("sha256", key).update(CONTEXT).digest();
  return createHmac("sha256", derived).update(payload).digest("base64url");
}

/** The scoped key: HMAC(root, "openbot:agent-run"), with no access to the root itself. */
export function deriveRunAssertionKey(root: string | Buffer): Buffer {
  return createHmac("sha256", root).update(CONTEXT).digest();
}

function signWithDerived(payload: string, derived: Buffer): string {
  return createHmac("sha256", derived).update(payload).digest("base64url");
}

function verify(
  assertion: unknown,
  derived: Buffer,
  now: number,
  options: VerifyRunOptions,
): RunAssertion | null {
  if (typeof assertion !== "string" || assertion.length === 0) return null;
  const split = assertion.lastIndexOf(".");
  if (split <= 0) return null;
  const payload = assertion.slice(0, split);
  const expected = Buffer.from(
    `${payload}.${signWithDerived(payload, derived)}`,
  );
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
  if (
    typeof claims.botId !== "string" ||
    typeof claims.actorId !== "string" ||
    typeof claims.runId !== "string" ||
    typeof claims.exp !== "number" ||
    claims.exp <= now
  ) {
    return null;
  }
  if (options.expectedBotId && claims.botId !== options.expectedBotId) {
    return null;
  }
  if (options.maxTtlMs !== undefined && claims.exp - now > options.maxTtlMs) {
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
    depth:
      typeof claims.depth === "number" &&
      Number.isInteger(claims.depth) &&
      claims.depth >= 0
        ? claims.depth
        : 0,
  };
}

export function verifyRunAssertionWithDerived(
  assertion: unknown,
  derived: Buffer,
  now = Date.now(),
  options: VerifyRunOptions = {},
): RunAssertion | null {
  return verify(assertion, derived, now, options);
}

export function verifyRunAssertion(
  assertion: unknown,
  key: string,
  now = Date.now(),
  options: VerifyRunOptions = {},
): RunAssertion | null {
  if (typeof assertion !== "string" || assertion.length === 0 || !key) {
    return null;
  }
  const split = assertion.lastIndexOf(".");
  if (split <= 0) return null;
  const payload = assertion.slice(0, split);
  const offered = Buffer.from(assertion);
  const matches = keyCandidates(key).some((candidate) => {
    const wanted = Buffer.from(`${payload}.${sign(payload, candidate)}`);
    return offered.length === wanted.length && timingSafeEqual(offered, wanted);
  });
  if (!matches) return null;
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    typeof claims.botId !== "string" ||
    typeof claims.actorId !== "string" ||
    typeof claims.runId !== "string" ||
    typeof claims.exp !== "number" ||
    claims.exp <= now
  ) {
    return null;
  }
  if (options.expectedBotId && claims.botId !== options.expectedBotId) {
    return null;
  }
  if (options.maxTtlMs !== undefined && claims.exp - now > options.maxTtlMs) {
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
    depth:
      typeof claims.depth === "number" &&
      Number.isInteger(claims.depth) &&
      claims.depth >= 0
        ? claims.depth
        : 0,
  };
}
