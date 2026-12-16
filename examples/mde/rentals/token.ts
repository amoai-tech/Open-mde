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
 *
 * The shared implementation lives in shared/authority-kernel.ts; these exports are
 * kept here for existing callers.
 */
export {
  ACTOR_TOKEN_AUDIENCE,
  ACTOR_TOKEN_ISSUER,
  ACTOR_TOKEN_KEY_VARIABLE,
  ACTOR_TOKEN_TTL_SECONDS,
  type ActorAuthority,
  actorTokenKey,
  type MintActorTokenOptions,
  mintActorToken,
} from "../../../shared/authority-kernel";
