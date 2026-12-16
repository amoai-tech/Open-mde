-- Read-only lookup from a verified native actor id to the one business profile.
--
-- The actor id arrives in OpenBot's signed run assertion and is verified by the trusted harness
-- before this function is called. It only reads the canonical mapping; it never creates a profile
-- and never exposes any other column.
create or replace function mde_private.resolve_profile_actor(p_actor_id text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id
  from public.profiles p
  where p.identity_issuer = 'mde-native-development'
    and p.identity_subject = p_actor_id
  limit 1
$function$;

revoke all on function mde_private.resolve_profile_actor(text) from public;
grant execute on function mde_private.resolve_profile_actor(text) to mde_profile_runtime;
-- Changing an owner needs CREATE on the schema; grant it only for this transfer.
grant create on schema mde_private to mde_profile_writer;
alter function mde_private.resolve_profile_actor(text) owner to mde_profile_writer;
revoke create on schema mde_private from mde_profile_writer;
