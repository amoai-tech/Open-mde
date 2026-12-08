-- Replace the resolver body as the restricted owner. Schema CREATE is
-- temporary and revoked after the function is replaced.
GRANT CREATE ON SCHEMA mde_private TO mde_profile_writer;
SET LOCAL ROLE mde_profile_writer;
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
REVOKE ALL ON FUNCTION "mde_private"."resolve_profile_actor"(text) FROM "mde_profile_runtime";

RESET ROLE;
REVOKE CREATE ON SCHEMA mde_private FROM mde_profile_writer;

-- Restore actor-scoped visibility; the resolver sets both settings transaction-locally.
DROP POLICY "profile_writer_select" ON "public"."profiles";

CREATE POLICY "profile_writer_select" ON "public"."profiles"
  FOR SELECT
  TO "mde_profile_writer"
  USING
    (((identity_issuer = (SELECT current_setting('mde.actor_issuer'::text, true))) AND (identity_subject = (SELECT current_setting('mde.actor_subject'::text, true)))));
