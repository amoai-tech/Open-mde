-- Disposable QA only. Exercises the function boundary using the current migration
-- connection as a temporary login binding, then rolls back all changes.
begin;
grant mde_profile_runtime to postgres with inherit false, set true;
insert into mde_private.profile_issuers(runtime_login, issuer)
values (session_user, 'qa-openbot');
set local role mde_profile_runtime;
do $$
declare a uuid; b uuid;
begin
  a := mde_private.ensure_profile('qa-openbot','actor-a','same@example.invalid','A');
  if a is distinct from mde_private.ensure_profile('qa-openbot','actor-a','changed@example.invalid','Changed') then
    raise exception 'Repeated sign-in created another profile';
  end if;
  b := mde_private.ensure_profile('qa-openbot','actor-b','same@example.invalid','B');
  if a = b then raise exception 'Identity collision'; end if;
  begin
    perform mde_private.ensure_profile('wrong-issuer','actor-a','same@example.invalid','A');
    raise exception 'Wrong issuer accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform mde_private.ensure_profile('qa-openbot','actor-long','a@example.invalid',repeat('a',101));
    raise exception 'Long name accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.profiles(identity_issuer,identity_subject,email)
      values ('qa-openbot','forged','a@example.invalid');
    raise exception 'Runtime direct insert accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.profiles set updated_at = now();
    raise exception 'Runtime direct update accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform id from public.profiles;
    raise exception 'Runtime direct read accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into mde_private.profile_issuers values (session_user,'forged');
    raise exception 'Runtime issuer write accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
declare r text;
begin
  if (select count(*) from mde_private.profile_provision_audit) <> 3 then
    raise exception 'Unexpected provisioning receipt count';
  end if;
  if (select count(*) from public.profiles where identity_issuer='qa-openbot') <> 2 then
    raise exception 'Unexpected profile count';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.profiles'::regclass) then
    raise exception 'Profiles missing RLS';
  end if;
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'public.profiles','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      or has_any_column_privilege(r,'public.profiles','SELECT,INSERT,UPDATE,REFERENCES')
      or has_schema_privilege(r,'mde_private','USAGE,CREATE')
      or has_function_privilege(r,'mde_private.ensure_profile(text,text,text,text)','EXECUTE') then
      raise exception 'Unexpected API role privilege: %', r;
    end if;
  end loop;
  if has_any_column_privilege('mde_profile_runtime','public.profiles','SELECT,INSERT,UPDATE,REFERENCES')
     or has_table_privilege('mde_profile_runtime','public.profiles','DELETE,TRUNCATE,TRIGGER')
     or pg_has_role('mde_profile_runtime','mde_profile_writer','MEMBER') then
    raise exception 'Runtime can bypass profile function';
  end if;
  if not exists (select 1 from pg_proc p join pg_roles r on p.proowner=r.oid
    where p.oid='mde_private.ensure_profile(text,text,text,text)'::regprocedure
    and p.prosecdef and r.rolname='mde_profile_writer' and not r.rolcanlogin and not r.rolbypassrls and not r.rolsuper) then
    raise exception 'Unsafe provisioning function owner';
  end if;
  begin
    insert into public.profiles(identity_issuer,identity_subject,email,full_name)
      values ('qa-openbot','long-name','a@example.invalid',repeat('a',101));
    raise exception 'Table accepted long name';
  exception when check_violation then null;
  end;
end $$;
rollback;
