SET local check_function_bodies = off;

-- The migration operator has SET, not INHERIT, on the existing owner.
SET LOCAL ROLE mde_profile_writer;
REVOKE ALL ON FUNCTION "mde_private"."resolve_profile_actor"(text) FROM "mde_profile_runtime";

RESET ROLE;

-- Preserve the historical policy predicate; evaluate request settings once.
DROP POLICY "profile_writer_select" ON "public"."profiles";

CREATE POLICY "profile_writer_select" ON "public"."profiles"
  FOR SELECT
  TO "mde_profile_writer"
  USING
    ((((identity_issuer = ( SELECT current_setting('mde.actor_issuer'::text, true) AS current_setting)) AND (identity_subject = ( SELECT current_setting('mde.actor_subject'::text,
    true) AS current_setting))) OR (identity_issuer = 'mde-native-development'::text)));
