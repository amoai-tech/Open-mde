-- A restricted function owner needs temporary schema CREATE to receive ownership.
grant create on schema mde_private to mde_token_verifier;
ALTER FUNCTION "mde_private"."verify_actor_token"(text) OWNER TO "mde_token_verifier";
revoke create on schema mde_private from mde_token_verifier;

