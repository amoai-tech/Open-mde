CREATE OR REPLACE FUNCTION mde_private.ensure_profile (
  p_issuer  text,
  p_subject text,
  p_email   text,
  p_name    text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare v_profile_id uuid;
begin
  if not exists (
    select 1 from mde_private.profile_issuers
    where runtime_login = session_user and issuer = p_issuer
  ) then
    raise exception 'Profile issuer not authorized' using errcode = '42501';
  end if;
  if p_subject is null or length(p_subject) not between 1 and 512
     or btrim(p_subject) = ''
     or p_email is null or length(p_email) not between 1 and 320
     or btrim(p_email) = ''
     or length(p_name) > 100 then
    raise exception 'Invalid profile input' using errcode = '22023';
  end if;
  perform pg_catalog.set_config('mde.actor_issuer', p_issuer, true);
  perform pg_catalog.set_config('mde.actor_subject', p_subject, true);
  insert into public.profiles (identity_issuer, identity_subject, email, full_name)
  values (p_issuer, p_subject, p_email, p_name)
  on conflict (identity_issuer, identity_subject) do update
    set updated_at = greatest(profiles.updated_at, pg_catalog.clock_timestamp())
  returning id into v_profile_id;
  insert into mde_private.profile_provision_audit (profile_id) values (v_profile_id);
  return v_profile_id;
end;
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) TO "mde_profile_runtime";

REVOKE ALL ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) FROM "mde_profile_writer";

GRANT EXECUTE ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) TO "mde_profile_writer";

grant create on schema mde_private to mde_profile_writer;
ALTER FUNCTION "mde_private"."ensure_profile"(text, text, text, text) OWNER TO "mde_profile_writer";
revoke create on schema mde_private from mde_profile_writer;
