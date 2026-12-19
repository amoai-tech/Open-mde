/**
 * Shared authority primitives for the native Mastra identity boundary.
 *
 * The repository's shared kernel owns these contracts so core Mastra and the MDE examples use one
 * implementation without a reverse dependency on examples. The example modules re-export them for
 * existing callers.
 */
import { createHmac } from "node:crypto";

export const ACTOR_TOKEN_AUDIENCE = "mde-mastra";
export const ACTOR_TOKEN_ISSUER = "mde-profile";
export const ACTOR_TOKEN_KEY_VARIABLE = "MDE_ACTOR_TOKEN_KEY";
/** Below the database's 60-second ceiling, so a second of rounding cannot exceed it. */
export const ACTOR_TOKEN_TTL_SECONDS = 55;

const ACTOR_TOKEN_KEY = /^[\x21-\x7e]{32,256}$/;
const PROFILE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Server-owned, no-argument source of the current actor token; null means no authority. */
export type ActorAuthority = { tokenForRun(): Promise<string | null> };

/** The configured signing key, or null when the trusted service has none. Never logged. */
export function actorTokenKey(
  env: Record<string, string | undefined>,
): string | null {
  const key =
    Object.entries(env).find(
      ([name]) => name === ACTOR_TOKEN_KEY_VARIABLE,
    )?.[1] ?? "";
  return ACTOR_TOKEN_KEY.test(key) ? key : null;
}

export type MintActorTokenOptions = {
  profileId: string;
  key: string;
  now?: Date;
  /** Upper bound from the verified native run, in milliseconds. */
  expiresAtMs: number;
};

export function mintActorToken({
  profileId,
  key,
  now = new Date(),
  expiresAtMs,
}: MintActorTokenOptions): string {
  // Never quote the value, not even the reason it was refused.
  const invalid = () => new Error("Invalid MDE actor token input");
  if (
    !ACTOR_TOKEN_KEY.test(key) ||
    !PROFILE_ID.test(profileId) ||
    !Number.isFinite(now.getTime()) ||
    !Number.isSafeInteger(expiresAtMs)
  )
    throw invalid();
  const issuedAt = Math.floor(now.getTime() / 1000);
  const expiresAt = Math.min(
    issuedAt + ACTOR_TOKEN_TTL_SECONDS,
    Math.floor(expiresAtMs / 1000),
  );
  if (!Number.isFinite(expiresAt) || expiresAt <= issuedAt) throw invalid();
  const encoded = Buffer.from(
    JSON.stringify({
      sub: profileId.toLowerCase(),
      aud: ACTOR_TOKEN_AUDIENCE,
      iss: ACTOR_TOKEN_ISSUER,
      iat: issuedAt,
      exp: expiresAt,
    }),
    "utf8",
  ).toString("hex");
  const signature = createHmac("sha256", key)
    .update(encoded, "utf8")
    .digest("hex");
  return `${encoded}.${signature}`;
}

export type RentalErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "NOT_BOOKABLE"
  | "CONFLICT"
  | "CONFIGURATION"
  | "UNAVAILABLE"
  | "OUTCOME_UNKNOWN";

const SAFE_MESSAGES = new Map<RentalErrorCode, string>([
  ["INVALID_INPUT", "The request was not valid."],
  ["UNAUTHENTICATED", "Sign in again to continue."],
  ["FORBIDDEN", "You are not allowed to do that."],
  ["NOT_FOUND", "The rental listing was not found."],
  ["NOT_BOOKABLE", "This listing cannot be requested for a viewing right now."],
  ["CONFLICT", "The request key was already used for a different viewing."],
  ["CONFIGURATION", "The rental service is not configured correctly."],
  ["UNAVAILABLE", "The rental service is temporarily unavailable. Try again."],
  [
    "OUTCOME_UNKNOWN",
    "The outcome is unknown. Retry with the same request key before assuming it failed.",
  ],
]);

/** The only error shape a tool or caller may see. It holds no SQL, DSN or driver detail. */
export class RentalError extends Error {
  readonly code: RentalErrorCode;
  /** True only when the connection itself was lost; a timeout or a query error is not. */
  readonly connectionLost: boolean;

  constructor(code: RentalErrorCode, connectionLost = false) {
    super(
      SAFE_MESSAGES.get(code) ??
        "The rental service is temporarily unavailable. Try again.",
    );
    this.name = "RentalError";
    this.code = code;
    this.connectionLost = connectionLost;
  }
}
