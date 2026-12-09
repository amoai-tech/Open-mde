-- Disposable QA only. The provisioner and resolver are separate capabilities.
begin;
do $$
begin
  if has_function_privilege('mde_profile_runtime','mde_private.resolve_profile_actor(text)','EXECUTE')
    or not has_function_privilege('mde_profile_runtime','mde_private.ensure_profile(text,text,text,text)','EXECUTE')
    or not has_function_privilege('mde_actor_resolver','mde_private.resolve_profile_actor(text)','EXECUTE')
    or has_function_privilege('mde_actor_resolver','mde_private.ensure_profile(text,text,text,text)','EXECUTE')
    or has_any_column_privilege('mde_actor_resolver','public.profiles','SELECT,INSERT,UPDATE,REFERENCES')
    or has_function_privilege('mde_actor_resolver_login','mde_private.resolve_profile_actor(text)','EXECUTE')
    or not pg_has_role('mde_actor_resolver_login','mde_actor_resolver','SET')
    -- USAGE means immediately inherited privileges, unlike SET.
    or pg_has_role('mde_actor_resolver_login','mde_actor_resolver','USAGE')
    or has_function_privilege('anon','mde_private.resolve_profile_actor(text)','EXECUTE')
    or has_function_privilege('authenticated','mde_private.resolve_profile_actor(text)','EXECUTE')
    or has_function_privilege('service_role','mde_private.resolve_profile_actor(text)','EXECUTE')
    or has_function_privilege('mde_profile_writer','mde_private.resolve_profile_actor(text)','EXECUTE')
    or pg_has_role('mde_profile_writer','mde_actor_resolver_owner','MEMBER')
    or pg_has_role('mde_actor_resolver','mde_actor_resolver_owner','MEMBER')
    or pg_has_role('mde_actor_resolver_login','mde_actor_resolver_owner','MEMBER')
    or has_schema_privilege('mde_actor_resolver_owner','mde_private','CREATE')
    or has_function_privilege('mde_actor_resolver_owner','mde_private.ensure_profile(text,text,text,text)','EXECUTE')
    or has_any_column_privilege('mde_actor_resolver_owner','public.profiles','INSERT,UPDATE,REFERENCES')
    or has_table_privilege('mde_actor_resolver_owner','public.profiles','SELECT,DELETE,TRUNCATE,TRIGGER,MAINTAIN')
    or has_column_privilege('mde_actor_resolver_owner','public.profiles','email','SELECT')
    or has_column_privilege('mde_actor_resolver_owner','public.profiles','full_name','SELECT')
    or not exists (select 1 from pg_proc p join pg_roles r on r.oid = p.proowner
      where p.oid = 'mde_private.resolve_profile_actor(text)'::regprocedure
      and r.rolname = 'mde_actor_resolver_owner' and p.prosecdef
      and p.proconfig = array['search_path=""']::text[]
      and not (r.rolcanlogin or r.rolinherit or r.rolsuper or r.rolbypassrls
        or r.rolcreaterole or r.rolcreatedb or r.rolreplication))
  then raise exception 'Resolver ACL boundary failed'; end if;
end $$;
insert into public.profiles(identity_issuer,identity_subject,email)
values ('mde-native-development','acl-probe-a','a@example.invalid'),
       ('mde-native-development','acl-probe-b','b@example.invalid'),
       ('other-issuer','acl-probe-c','c@example.invalid');
set local role mde_profile_writer;
do $$
begin
  if exists (select id from public.profiles) then
    raise exception 'Writer read profiles without actor scope';
  end if;
  perform set_config('mde.actor_issuer','mde-native-development',true);
  perform set_config('mde.actor_subject','acl-probe-a',true);
  if (select count(id) from public.profiles) <> 1
    or exists (select id from public.profiles where identity_subject <> 'acl-probe-a')
  then raise exception 'Writer cross-customer read'; end if;
  update public.profiles set updated_at = now() where identity_subject = 'acl-probe-b';
  if found then raise exception 'Writer cross-customer update'; end if;
  begin
    perform mde_private.resolve_profile_actor('acl-probe-b');
    raise exception 'Writer invoked the separate resolver capability';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- The resolver owner itself must see no profiles outside its scoped lookup.
set local role mde_actor_resolver_owner;
do $$
begin
  perform set_config('mde.actor_issuer','',true);
  perform set_config('mde.actor_subject','',true);
  if exists (select id from public.profiles) then
    raise exception 'Resolver owner read profiles without actor scope';
  end if;
  perform set_config('mde.actor_issuer','mde-native-development',true);
  perform set_config('mde.actor_subject','acl-probe-a',true);
  if (select count(id) from public.profiles) <> 1
    or exists (select id from public.profiles where identity_subject <> 'acl-probe-a')
  then raise exception 'Resolver owner cross-customer read'; end if;
  perform set_config('mde.actor_issuer','other-issuer',true);
  perform set_config('mde.actor_subject','acl-probe-c',true);
  if exists (select id from public.profiles) then
    raise exception 'Resolver owner exposed a foreign issuer';
  end if;
  perform set_config('mde.actor_issuer','',true);
  perform set_config('mde.actor_subject','',true);
end $$;
reset role;

grant mde_actor_resolver to postgres with inherit false, set true;
set local role mde_actor_resolver;
do $$
begin
  if mde_private.resolve_profile_actor('acl-probe-a') is null
    or mde_private.resolve_profile_actor('acl-probe-b') is null
    or mde_private.resolve_profile_actor('acl-probe-c') is not null
    or mde_private.resolve_profile_actor('acl-probe-a') = mde_private.resolve_profile_actor('acl-probe-b')
    or mde_private.resolve_profile_actor('acl-probe-missing') is not null
  then raise exception 'Resolver issuer or lookup boundary failed'; end if;
  begin
    perform id from public.profiles;
    raise exception 'Resolver direct table read accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role mde_actor_resolver_owner;
do $$
begin
  if exists (select id from public.profiles) then
    raise exception 'Resolver left actor scope after lookup';
  end if;
end $$;
reset role;

-- Verify the writer policy itself, not only the resolver's WHERE clause.
set local role mde_profile_writer;
do $$
begin
  if (select count(*) from public.profiles where identity_issuer = 'mde-native-development') <> 0 then
    raise exception 'Unset actor settings exposed native profiles';
  end if;
  perform set_config('mde.actor_issuer', 'mde-native-development', true);
  perform set_config('mde.actor_subject', 'acl-probe-a', true);
  if (select count(*) from public.profiles) <> 1
    or (select identity_subject from public.profiles) <> 'acl-probe-a' then
    raise exception 'Writer actor scope exposed the wrong profile';
  end if;
end $$;
reset role;
rollback;
