-- Cluster-global roles: pg-delta database scope excludes role DDL.
-- SAN-1761: restricted write capability and the only business runtime login.
-- No credentials are stored here. The login has no password until the operator
-- sets one from the secret store, so it cannot authenticate by default.
do $$
declare r text;
begin
  foreach r in array array['mde_business_writer'] loop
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
      raise exception 'Unsafe existing business writer role: %', r;
    end if;
  end loop;

  if not exists (select 1 from pg_roles where rolname = 'mde_business_login') then
    execute 'create role mde_business_login login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls';
  end if;
  if exists (
    select 1 from pg_roles where rolname = 'mde_business_login'
      and (rolinherit or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls)
  ) or exists (
    select 1 from pg_auth_members m
    join pg_roles member on member.oid = m.member
    join pg_roles granted on granted.oid = m.roleid
    where member.rolname = 'mde_business_login'
      and granted.rolname not in ('mde_rental_reader', 'mde_business_reader')
  ) or exists (
    select 1 from pg_auth_members m
    join pg_roles granted on granted.oid = m.roleid
    join pg_roles member on member.oid = m.member
    where granted.rolname = 'mde_business_login'
      and member.rolname <> 'postgres'
  ) then
    raise exception 'Unsafe business runtime login';
  end if;
end $$;

do $$ begin execute 'grant mde_business_writer to postgres with inherit false, set true'; end $$;

do $$
begin
  execute 'revoke mde_business_writer from mde_business_login';
  execute 'grant mde_rental_reader, mde_business_reader to mde_business_login with inherit false, set true';
end $$;
