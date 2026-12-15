/**
 * MDE actor tokens: minting only, inside the trusted Mastra server process.
 *
 * `mde_private.verify_actor_token` (verified by the SQL probe) accepts:
 *   hex(payload_json) "." hex(hmac_sha256(data=hex_payload_json, key=secret))
 *   payload = { sub: profile UUID, aud: "mde-mastra", iss: "mde-profile", iat, exp }
 * and rejects `exp - iat` above 60 seconds, so a token lives at most 55 seconds.
 *
 * Tools never take a token as an argument. They read one from an `ActorAuthority`, which the
 * server builds only after a verified, once-claimed native run and a resolved profile
 * (agent-mastra/src/mastra/native-authority.ts). A token is never stored, logged or sent to the model.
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
  const key = env[ACTOR_TOKEN_KEY_VARIABLE] ?? "";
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
