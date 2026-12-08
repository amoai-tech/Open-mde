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
-- The isolated shadow creates this function as postgres before transfer.
GRANT CREATE ON SCHEMA mde_private TO mde_actor_resolver_owner;
ALTER FUNCTION mde_private.resolve_profile_actor(text) OWNER TO mde_actor_resolver_owner;
REVOKE CREATE ON SCHEMA mde_private FROM mde_actor_resolver_owner;
