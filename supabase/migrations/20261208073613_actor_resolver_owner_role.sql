-- Cluster-global prerequisite; exact copy at the start of the forward migration.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'mde_actor_resolver_owner') then
    create role mde_actor_resolver_owner nologin noinherit nosuperuser
      nocreatedb nocreaterole noreplication nobypassrls;
  end if;
  if exists (select 1 from pg_roles where rolname = 'mde_actor_resolver_owner'
    and (rolcanlogin or rolinherit or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls))
    or exists (select 1 from pg_auth_members where member = 'mde_actor_resolver_owner'::regrole)
    or exists (select 1 from pg_auth_members where roleid = 'mde_actor_resolver_owner'::regrole
      and member <> 'postgres'::regrole)
    then raise exception 'Unsafe resolver owner role'; end if;
end $$;
do $$ begin execute 'grant mde_actor_resolver_owner to postgres with inherit false, set true'; end $$;
