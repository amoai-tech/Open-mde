-- CLI-generated policy/column delta with explicit managed-owner ordering.
-- All statements run in the migration transaction. Temporary role membership
-- and schema CREATE are removed before commit; no runtime role gains SET.
-- Managed postgres is not a superuser. Refuse an unexpected predecessor
-- rather than widening ownership rights or silently migrating a different object.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = 'mde_private.resolve_profile_actor(text)'::regprocedure
      AND proowner = 'mde_profile_writer'::regrole
  ) OR NOT pg_has_role(current_user, 'mde_profile_writer', 'SET') THEN
    RAISE EXCEPTION 'Unexpected profile resolver ownership or missing operator SET permission';
  END IF;
END $$;
GRANT USAGE, CREATE ON SCHEMA mde_private TO mde_actor_resolver_owner;
GRANT mde_actor_resolver_owner TO mde_profile_writer WITH SET TRUE, INHERIT FALSE, ADMIN FALSE;
SET LOCAL ROLE mde_profile_writer;
ALTER FUNCTION mde_private.resolve_profile_actor(text) OWNER TO mde_actor_resolver_owner;
RESET ROLE;
REVOKE mde_actor_resolver_owner FROM mde_profile_writer;
REVOKE CREATE ON SCHEMA mde_private FROM mde_actor_resolver_owner;

SET LOCAL ROLE mde_actor_resolver_owner;
REVOKE ALL ON FUNCTION mde_private.resolve_profile_actor(text) FROM mde_profile_writer;
RESET ROLE;

DROP POLICY "profile_writer_select" ON "public"."profiles";

CREATE POLICY "profile_resolver_select" ON "public"."profiles"
  FOR SELECT
  TO "mde_actor_resolver_owner"
  USING
    ((identity_issuer = 'mde-native-development'::text)
    AND (identity_issuer = (SELECT current_setting('mde.actor_issuer'::text, true)))
    AND (identity_subject = (SELECT current_setting('mde.actor_subject'::text, true))));

CREATE POLICY "profile_writer_select" ON "public"."profiles"
  FOR SELECT
  TO "mde_profile_writer"
  USING
    (((identity_issuer = ( SELECT current_setting('mde.actor_issuer'::text, true) AS current_setting)) AND (identity_subject = ( SELECT current_setting('mde.actor_subject'::text,
    true) AS current_setting))));

REVOKE ALL ("identity_issuer") ON TABLE "public"."profiles" FROM "mde_actor_resolver_owner";

GRANT SELECT ("identity_issuer") ON TABLE "public"."profiles" TO "mde_actor_resolver_owner";

REVOKE ALL ("identity_subject") ON TABLE "public"."profiles" FROM "mde_actor_resolver_owner";

GRANT SELECT ("identity_subject") ON TABLE "public"."profiles" TO "mde_actor_resolver_owner";

REVOKE ALL ("id") ON TABLE "public"."profiles" FROM "mde_actor_resolver_owner";

GRANT SELECT ("id") ON TABLE "public"."profiles" TO "mde_actor_resolver_owner";
