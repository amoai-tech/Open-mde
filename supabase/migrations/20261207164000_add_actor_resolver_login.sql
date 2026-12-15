-- A resolver-only login: it may execute the actor resolver and nothing else.
-- The profile service keeps its existing login; this one cannot create or read profiles directly.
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

grant usage on schema mde_private to mde_actor_resolver;
set local role mde_profile_writer;
grant execute on function mde_private.resolve_profile_actor(text) to mde_actor_resolver;
reset role;
grant mde_actor_resolver to mde_actor_resolver_login with set true, inherit false;
