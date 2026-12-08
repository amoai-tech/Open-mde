-- Cluster roles required in the declarative shadow; historical DDL is in 20261207164000.
do $do$
begin
  if not exists (select 1 from pg_roles where rolname = 'mde_actor_resolver') then
    create role mde_actor_resolver nologin noinherit nosuperuser nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'mde_actor_resolver_login') then
    create role mde_actor_resolver_login login noinherit nosuperuser nobypassrls;
  end if;
end
$do$;

-- A repeated shadow load preserves an existing exact membership and rejects
-- unexpected membership options or duplicate grantors instead of widening it.
do $$
begin
  if not exists (
    select 1 from pg_auth_members
    where roleid = 'mde_actor_resolver'::regrole
      and member = 'mde_actor_resolver_login'::regrole
  ) then
    execute 'grant mde_actor_resolver to mde_actor_resolver_login with set true, inherit false, admin false';
  end if;
  if (select count(*) from pg_auth_members
      where roleid = 'mde_actor_resolver'::regrole
        and member = 'mde_actor_resolver_login'::regrole) <> 1
    or not exists (
      select 1 from pg_auth_members
      where roleid = 'mde_actor_resolver'::regrole
        and member = 'mde_actor_resolver_login'::regrole
        and set_option and not inherit_option and not admin_option
    ) then
    raise exception 'Unsafe actor resolver membership';
  end if;
end $$;
