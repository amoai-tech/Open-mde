-- Cluster-global roles: pg-delta database scope excludes role DDL.
-- SAN-1761: restricted write capability and the only business runtime login.
-- No credentials are stored here. The login has no password until the operator
-- sets one from the secret store, so it cannot authenticate by default.
do $$
declare r text;
  v_login_created boolean := false;
begin
  foreach r in array array['mde_business_writer', 'mde_token_verifier'] loop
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
      raise exception 'Unsafe existing restricted role: %', r;
    end if;
  end loop;

  if not exists (select 1 from pg_roles where rolname = 'mde_business_login') then
    execute 'create role mde_business_login login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls';
    v_login_created := true;
  end if;

  -- A pre-existing NOLOGIN role is enabled for the runtime; with no password it
  -- still cannot authenticate until the operator provisions one.
  if exists (select 1 from pg_roles where rolname = 'mde_business_login' and not rolcanlogin) then
    execute 'alter role mde_business_login login';
    -- Re-enabling a previously disabled login must not restore its old
    -- credential. Clear it so the operator provisions a fresh password.
    execute 'alter role mde_business_login password null';
  end if;

  if exists (
    select 1 from pg_roles where rolname = 'mde_business_login'
      and (rolinherit or rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls)
  ) then
    raise exception 'Unsafe business runtime login attributes';
  end if;

  -- A freshly created LOGIN is passwordless. Never strip an operator-provisioned
  -- password on a re-apply of this migration.
  if v_login_created then
    execute 'alter role mde_business_login password null';
  end if;

  -- The runtime contract has no object ownership and no direct table grants.
  if exists (select 1 from pg_class c where c.relowner = 'mde_business_login'::regrole)
     or exists (select 1 from pg_namespace n where n.nspowner = 'mde_business_login'::regrole) then
    raise exception 'Business runtime login owns objects';
  end if;

  if exists (
    select 1 from information_schema.role_table_grants where grantee = 'mde_business_login'
  ) then
    raise exception 'Business runtime login has direct table privileges';
  end if;

  -- Only the public rental reader membership is allowed, without ADMIN OPTION.
  if exists (
    select 1 from pg_auth_members m
    join pg_roles member on member.oid = m.member
    join pg_roles granted on granted.oid = m.roleid
    where member.rolname = 'mde_business_login'
      and (granted.rolname <> 'mde_rental_reader' or m.admin_option)
  ) then
    raise exception 'Business runtime login has an unsafe membership';
  end if;

  if exists (
    select 1 from pg_auth_members m
    join pg_roles granted on granted.oid = m.roleid
    join pg_roles member on member.oid = m.member
    where granted.rolname = 'mde_business_login' and member.rolname <> 'postgres'
  ) then
    raise exception 'Business runtime login is granted to another role';
  end if;
end $$;

do $$
begin
  execute 'grant mde_business_writer to postgres with inherit false, set true';
  execute 'grant mde_token_verifier to postgres with inherit false, set true';
end $$;

do $$
begin
  execute 'revoke mde_business_reader from mde_business_login';
  execute 'revoke mde_business_writer from mde_business_login';
  execute 'revoke mde_token_verifier from mde_business_login';
  execute 'grant mde_rental_reader to mde_business_login with inherit false, set true, admin false';
end $$;
