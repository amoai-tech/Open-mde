-- Lookup only; caller must be the dedicated resolver capability.
CREATE OR REPLACE FUNCTION mde_private.resolve_profile_actor(p_actor_id text)
  RETURNS uuid
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select p.id
  from public.profiles p
  where p.identity_issuer = 'mde-native-development'
    and p.identity_subject = p_actor_id
  limit 1
$function$;

REVOKE ALL ON FUNCTION mde_private.resolve_profile_actor(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mde_private.resolve_profile_actor(text) TO mde_actor_resolver;
REVOKE EXECUTE ON FUNCTION mde_private.resolve_profile_actor(text) FROM mde_profile_runtime;
-- The migration operator must be able to SET ROLE to the new owner, as
-- established by _custom/business_roles.sql. Temporary schema CREATE is
-- also required for ALTER FUNCTION OWNER TO; it is revoked immediately.
GRANT CREATE ON SCHEMA mde_private TO mde_profile_writer;
ALTER FUNCTION mde_private.resolve_profile_actor(text) OWNER TO mde_profile_writer;
REVOKE CREATE ON SCHEMA mde_private FROM mde_profile_writer;
