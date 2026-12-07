-- SAN-1807: reviewed operational provisioning, not a business migration.
-- Run only on the expressly authorized NEW MDE Supabase project as its
-- migration operator, after independent review and backup verification.
-- The adapter owns table DDL. No passwords or LOGIN enablement here.
begin;

do $$
declare
  r text;
begin
  if current_database() <> 'postgres' or current_user <> 'postgres' then
    raise exception 'Expected the approved Supabase postgres database/operator';
  end if;
  foreach r in array array['mde_mastra_owner','mde_mastra_runtime'] loop
    if not exists (select 1 from pg_roles where rolname=r) then
      execute format('create role %I nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls',r);
    end if;
    if exists (select 1 from pg_roles where rolname=r and
      (rolinherit or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls))
      or exists (select 1 from pg_auth_members m join pg_roles x on x.oid=m.member where x.rolname=r)
      or exists (select 1 from pg_auth_members m join pg_roles x on x.oid=m.roleid
        join pg_roles member on member.oid=m.member
        where x.rolname=r and member.rolname not in ('postgres','supabase_admin')) then
      raise exception 'Unsafe existing Mastra role';
    end if;
  end loop;
end $$;

-- Supabase's postgres operator must be able to assign ownership. No app role
-- becomes a member of either storage role. Existing LOGIN state is preserved.
-- set true lets the operator SET ROLE to the owner for the DDL below; inherit
-- false keeps the operator from inheriting owner rights for ordinary statements.
grant mde_mastra_owner to postgres with inherit false, set true;
create schema if not exists mastra_private authorization mde_mastra_owner;
do $$
begin
  if not exists (select 1 from pg_namespace where nspname='mastra_private'
    and nspowner='mde_mastra_owner'::regrole) then
    raise exception 'Unexpected private schema owner';
  end if;
end $$;

set local role mde_mastra_owner;
revoke all on schema mastra_private from public, anon, authenticated, service_role;
grant usage on schema mastra_private to mde_mastra_runtime;
alter default privileges in schema mastra_private
  grant select, insert, update, delete on tables to mde_mastra_runtime;
alter default privileges revoke execute on functions from public;
reset role;

alter role mde_mastra_owner in database postgres set search_path = pg_catalog, mastra_private, pg_temp;
alter role mde_mastra_runtime in database postgres set search_path = pg_catalog, mastra_private, pg_temp;
commit;
