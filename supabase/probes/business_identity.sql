-- Run after the draft migration in a disposable business database.
begin;
set local role postgres;
do $$
declare
  a uuid;
  b uuid;
  c uuid;
  r text;
  issuer text := 'qa-openbot-' || gen_random_uuid()::text;
begin
  a := mde_private.ensure_profile(issuer,'actor-a','same@example.invalid','A');
  if a is distinct from mde_private.ensure_profile(issuer,'actor-a','changed@example.invalid','Changed') then
    raise exception 'Repeated sign-in created another profile';
  end if;
  b := mde_private.ensure_profile(issuer,'actor-b','same@example.invalid','B');
  c := mde_private.ensure_profile(issuer || '-other','actor-a','same@example.invalid','C');
  if a = b or a = c or b = c then raise exception 'Identity collision'; end if;
  if (select count(*) from public.profiles where identity_issuer in (issuer, issuer || '-other')) <> 3 then raise exception 'Unexpected profile count'; end if;
  if not (select relrowsecurity from pg_class where oid='public.profiles'::regclass) then
    raise exception 'Profiles missing RLS';
  end if;
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'public.profiles','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      or has_schema_privilege(r,'mde_private','USAGE,CREATE')
      or has_function_privilege(r,'mde_private.ensure_profile(text,text,text,text)','EXECUTE') then
      raise exception 'Unexpected profile provisioning privilege for %', r;
    end if;
  end loop;
end $$;
rollback;
