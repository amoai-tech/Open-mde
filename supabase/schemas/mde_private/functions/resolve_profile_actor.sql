-- Lookup only; caller must be the dedicated resolver capability.
CREATE OR REPLACE FUNCTION mde_private.resolve_profile_actor(p_actor_id text)
  RETURNS uuid
  LANGUAGE plpgsql
  VOLATILE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_profile_id uuid;
begin
  perform pg_catalog.set_config('mde.actor_issuer', 'mde-native-development', true);
  perform pg_catalog.set_config('mde.actor_subject', p_actor_id, true);
  select p.id into v_profile_id
  from public.profiles p
  where p.identity_issuer = 'mde-native-development'
    and p.identity_subject = p_actor_id
  limit 1;
  perform pg_catalog.set_config('mde.actor_issuer', '', true);
  perform pg_catalog.set_config('mde.actor_subject', '', true);
  return v_profile_id;
exception when others then
  perform pg_catalog.set_config('mde.actor_issuer', '', true);
  perform pg_catalog.set_config('mde.actor_subject', '', true);
  raise;
end;
$function$;

REVOKE ALL ON FUNCTION mde_private.resolve_profile_actor(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mde_private.resolve_profile_actor(text) TO mde_actor_resolver;
REVOKE EXECUTE ON FUNCTION mde_private.resolve_profile_actor(text) FROM mde_profile_runtime;
-- The isolated shadow creates this function as postgres before transfer.
GRANT CREATE ON SCHEMA mde_private TO mde_actor_resolver_owner;
ALTER FUNCTION mde_private.resolve_profile_actor(text) OWNER TO mde_actor_resolver_owner;
REVOKE CREATE ON SCHEMA mde_private FROM mde_actor_resolver_owner;
