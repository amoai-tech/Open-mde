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
  then raise exception 'Resolver ACL boundary failed'; end if;
end $$;
insert into public.profiles(identity_issuer,identity_subject,email)
values ('mde-native-development','acl-probe-a','a@example.invalid'),
       ('other-issuer','acl-probe-b','b@example.invalid');
grant mde_actor_resolver to postgres with inherit false, set true;
set local role mde_actor_resolver;
do $$
begin
  if mde_private.resolve_profile_actor('acl-probe-a') is null
    or mde_private.resolve_profile_actor('acl-probe-b') is not null
    or mde_private.resolve_profile_actor('acl-probe-missing') is not null
  then raise exception 'Resolver issuer or lookup boundary failed'; end if;
  begin
    perform id from public.profiles;
    raise exception 'Resolver direct table read accepted';
  exception when insufficient_privilege then null;
  end;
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
