-- Cluster-global roles: pg-delta database scope excludes role DDL.
-- Preserve canonical restricted role guards. No credentials or runtime logins.
do $$
declare r text;
begin
  foreach r in array array['mde_profile_runtime','mde_profile_writer','mde_rental_reader','mde_business_reader'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls', r);
    end if;
    if exists (
      select 1 from pg_roles where rolname = r
        and (rolcanlogin or rolinherit or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls)
    ) or exists (
      select 1 from pg_auth_members m join pg_roles p on p.oid = m.member where p.rolname = r
    ) or exists (
      select 1 from pg_auth_members m join pg_roles p on p.oid = m.roleid
      join pg_roles member on member.oid = m.member
      where p.rolname = r and member.rolname <> 'postgres'
    ) or pg_has_role('anon', r, 'MEMBER')
      or pg_has_role('authenticated', r, 'MEMBER')
      or pg_has_role('service_role', r, 'MEMBER') then
      raise exception 'Unsafe existing profile role: %', r;
    end if;
  end loop;
end $$;

do $$ begin execute 'grant mde_profile_writer to postgres with inherit false, set true'; end $$;

-- PostgreSQL requires schema CREATE for transfer to a restricted function owner.
-- Only the no-login writer may create during this reviewed migration sequence.
-- The declarative final state revokes CREATE; no runtime login is provisioned.
create schema mde_private;
revoke all on schema mde_private from public, anon, authenticated, service_role;
grant create on schema mde_private to mde_profile_writer;
