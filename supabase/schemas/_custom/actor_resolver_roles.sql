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

do $$ begin execute 'grant mde_actor_resolver to mde_actor_resolver_login with set true, inherit false'; end $$;
