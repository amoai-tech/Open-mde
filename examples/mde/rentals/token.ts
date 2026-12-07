/**
 * MDE actor tokens: minting only, inside the trusted server boundary.
 *
 * The database does not trust a caller-set UUID. `mde_private.request_viewing` and
 * `mde_private.list_my_viewings` take an actor token, verify it with
 * `mde_private.verify_actor_token`, and derive the actor from it. The token is:
 *
 *   hex(payload_json) "." hex(hmac_sha256(data=hex_payload_json, key=secret))
 *   payload = { sub: profile UUID, aud: "mde-mastra", iss: "mde-profile", iat, exp }
 *
 * `verify_actor_token` rejects a payload that is not hex, a signature that is not 64 hex characters
 * (exactly 32 bytes), `aud`/`iss` other than the two above, an `exp - iat` above 60 seconds, an
 * `iat` more than five seconds ahead and an expired `exp`. It reads the single `primary` key row,
 * which the operator keeps equal to this service's `MDE_ACTOR_TOKEN_KEY`.
 *
 * WHO MAY MINT, AND WHERE IDENTITY ENTERS
 *
 * A token is minted in the trusted server process that verified the native session with
 * `verifyOpenBotPerson` (examples/mde/data/identity.ts) and mapped that person to a business profile
 * with the profile store. `mintActorTokenForVerifiedPerson` refuses any object the identity verifier
 * did not brand, so a structurally identical object, a model argument, a browser field or an AG-UI
 * context entry cannot become an actor.
 *
 * Tools never accept a token as an argument. They read it from an `ActorAuthority`, a server-owned
 * object with a no-argument `tokenForRun()` that the deployment implements over its own per-request
 * context (for example AsyncLocalStorage in the same-origin service).
 *
 * The gap this repository cannot close yet: the pinned native OpenBot server authenticates itself to
 * the remote Mastra harness with `MANAGED_AGENT_TOKEN` (a machine token), but does not forward a
 * verified per-run actor assertion the harness can trust. Until that supported transport exists,
 * the Mastra process has no verified person to mint from, so it wires `unavailableActorAuthority()`
 * and the two identity-bearing tools fail closed with UNAUTHENTICATED. Do not work around this with
 * a token in a tool argument, a public token endpoint or a caller-supplied profile id. The operator
 * who provisions the business database must also set `MDE_ACTOR_TOKEN_KEY` (32-256 characters) on
 * whichever trusted server mints, and the same value in `mde_private.actor_token_keys.primary`.
 */
import { createHmac } from "node:crypto";
import {
  assertVerifiedPerson,
  type verifyOpenBotPerson,
} from "../data/identity";

export const ACTOR_TOKEN_AUDIENCE = "mde-mastra";
export const ACTOR_TOKEN_ISSUER = "mde-profile";
export const ACTOR_TOKEN_KEY_VARIABLE = "MDE_ACTOR_TOKEN_KEY";
/**
 * Below the database's 60-second ceiling: a token is minted per operation, and a second of clock
 * rounding must not put `exp - iat` over the limit or make a just-minted token look expired.
 */
export const ACTOR_TOKEN_TTL_SECONDS = 55;

type VerifiedPerson = Awaited<ReturnType<typeof verifyOpenBotPerson>>;

const ACTOR_TOKEN_KEY = /^[\x21-\x7e]{32,256}$/;
const PROFILE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidTokenInput(): never {
  // Never quote the value, not even its length or the reason it was refused.
  throw new Error("Invalid MDE actor token input");
}

/** The configured signing key, or null when the trusted service has none. Never logged. */
export function actorTokenKey(
  env: Record<string, string | undefined>,
): string | null {
  const key = env[ACTOR_TOKEN_KEY_VARIABLE] ?? "";
  if (!ACTOR_TOKEN_KEY.test(key)) return null;
  return key;
}

export type MintActorTokenOptions = {
  profileId: string;
  key: string;
  now?: Date;
};

/**
 * Mint one short-lived token for a profile UUID.
 *
 * The payload is signed exactly as sent, so `verify_actor_token` can recompute the HMAC over the
 * lower-case hex segment.
 */
export function mintActorToken({
  profileId,
  key,
  now = new Date(),
}: MintActorTokenOptions): string {
  if (!ACTOR_TOKEN_KEY.test(key) || !PROFILE_ID.test(profileId))
    invalidTokenInput();
  if (!Number.isFinite(now.getTime())) invalidTokenInput();

  const issuedAt = Math.floor(now.getTime() / 1000);
  const payload = JSON.stringify({
    sub: profileId.toLowerCase(),
    aud: ACTOR_TOKEN_AUDIENCE,
    iss: ACTOR_TOKEN_ISSUER,
    iat: issuedAt,
    exp: issuedAt + ACTOR_TOKEN_TTL_SECONDS,
  });
  const encoded = Buffer.from(payload, "utf8").toString("hex");
  const signature = createHmac("sha256", key)
    .update(encoded, "utf8")
    .digest("hex");
  return `${encoded}.${signature}`;
}

/**
 * The only function that turns a native session into actor authority.
 *
 * `resolveProfileId` is the trusted profile store (`profileStore` in examples/mde/data/provision.ts
 * or an equivalent same-process call). The branded person is required, so this cannot be called
 * with fields taken from a request body or a model.
 */
export async function mintActorTokenForVerifiedPerson(
  person: VerifiedPerson,
  resolveProfileId: (person: VerifiedPerson) => Promise<string>,
  key: string,
  now?: Date,
): Promise<string> {
  assertVerifiedPerson(person);
  const profileId = await resolveProfileId(person);
  return mintActorToken({ profileId, key, now });
}

/**
 * Server-owned source of the actor token for the current operation.
 *
 * Deliberately takes no argument: there is nothing for a model, a prompt or a browser payload to
 * influence. `null` means "this run has no verified actor", and the tools refuse the operation.
 */
export interface ActorAuthority {
  tokenForRun(): Promise<string | null>;
}

/**
 * The honest authority for a process that cannot verify a native session.
 *
 * The remote Mastra harness uses this today (see the module comment). It never returns a token, so
 * `requestViewing` and `listMyViewings` answer UNAUTHENTICATED instead of inventing an actor.
 */
export function unavailableActorAuthority(): ActorAuthority {
  return Object.freeze({
    tokenForRun: async () => null,
  });
}
