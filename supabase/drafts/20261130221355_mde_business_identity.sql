-- Draft identity foundation: PostgreSQL 17+ required (runtime transaction_timeout).
-- Activate only after native actor transport and identity reconciliation are proven.
set local lock_timeout = '5s';
set local statement_timeout = '30s';
do $$ begin
  if current_setting('server_version_num')::integer < 170000 then
    raise exception 'MDE identity requires PostgreSQL 17 or newer';
  end if;
end $$;

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  identity_issuer text not null check (length(identity_issuer) between 1 and 256),
  identity_subject text not null check (length(identity_subject) between 1 and 512),
  email text not null check (length(email) between 1 and 320),
  full_name text check (length(full_name) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (identity_issuer, identity_subject)
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated, service_role;

-- Separate the invocable capability from the function's non-login owner.
do $$
declare r text;
begin
  foreach r in array array['mde_profile_runtime','mde_profile_writer'] loop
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

create schema mde_private;
revoke all on schema mde_private from public, anon, authenticated, service_role;

-- Operator-managed binding of a dedicated database login to exactly one issuer.
-- No rows until deployment configuration is independently verified.
create table mde_private.profile_issuers (
  runtime_login name primary key,
  issuer text not null check (length(issuer) between 1 and 256)
);
alter table mde_private.profile_issuers enable row level security;
revoke all on mde_private.profile_issuers from public, anon, authenticated, service_role, mde_profile_runtime;
grant select on mde_private.profile_issuers to mde_profile_writer;
create policy profile_issuer_lookup on mde_private.profile_issuers
  for select to mde_profile_writer using (runtime_login = session_user);

grant usage on schema public, mde_private to mde_profile_writer;
grant select (id, identity_issuer, identity_subject, updated_at),
      insert (identity_issuer, identity_subject, email, full_name),
      update (updated_at) on public.profiles to mde_profile_writer;

create policy profile_writer_select on public.profiles
  for select to mde_profile_writer
  using (identity_issuer = current_setting('mde.actor_issuer', true)
     and identity_subject = current_setting('mde.actor_subject', true));
create policy profile_writer_insert on public.profiles
  for insert to mde_profile_writer
  with check (identity_issuer = current_setting('mde.actor_issuer', true)
     and identity_subject = current_setting('mde.actor_subject', true));
create policy profile_writer_update on public.profiles
  for update to mde_profile_writer
  using (identity_issuer = current_setting('mde.actor_issuer', true)
     and identity_subject = current_setting('mde.actor_subject', true))
  with check (identity_issuer = current_setting('mde.actor_issuer', true)
     and identity_subject = current_setting('mde.actor_subject', true));

-- An append-only receipt for every successful provisioning, including repeat calls.
create table mde_private.profile_provision_audit (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id),
  runtime_login name not null default session_user,
  occurred_at timestamptz not null default clock_timestamp()
);
alter table mde_private.profile_provision_audit enable row level security;
revoke all on mde_private.profile_provision_audit from public, anon, authenticated, service_role, mde_profile_runtime;
grant insert (profile_id) on mde_private.profile_provision_audit to mde_profile_writer;
create policy profile_audit_insert on mde_private.profile_provision_audit
  for insert to mde_profile_writer with check (
    exists (select 1 from public.profiles p where p.id = profile_id)
  );

create function mde_private.ensure_profile(p_issuer text, p_subject text, p_email text, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_profile_id uuid;
begin
  if not exists (
    select 1 from mde_private.profile_issuers
    where runtime_login = session_user and issuer = p_issuer
  ) then
    raise exception 'Profile issuer not authorized' using errcode = '42501';
  end if;
  if p_subject is null or length(p_subject) not between 1 and 512
     or btrim(p_subject) = ''
     or p_email is null or length(p_email) not between 1 and 320
     or btrim(p_email) = ''
     or length(p_name) > 100 then
    raise exception 'Invalid profile input' using errcode = '22023';
  end if;
  perform pg_catalog.set_config('mde.actor_issuer', p_issuer, true);
  perform pg_catalog.set_config('mde.actor_subject', p_subject, true);
  insert into public.profiles (identity_issuer, identity_subject, email, full_name)
  values (p_issuer, p_subject, p_email, p_name)
  on conflict (identity_issuer, identity_subject) do update
    set updated_at = greatest(profiles.updated_at, pg_catalog.clock_timestamp())
  returning id into v_profile_id;
  insert into mde_private.profile_provision_audit (profile_id) values (v_profile_id);
  return v_profile_id;
end;
$$;
-- The owner is not the table owner, has no BYPASSRLS, and cannot log in.
-- PostgreSQL requires the migration writer to be able to SET ROLE to change ownership.
grant mde_profile_writer to postgres with inherit false, set true;
grant create on schema mde_private to mde_profile_writer;
revoke all on function mde_private.ensure_profile(text,text,text,text) from public, anon, authenticated, service_role;
grant usage on schema mde_private to mde_profile_runtime;
grant execute on function mde_private.ensure_profile(text,text,text,text) to mde_profile_runtime;
alter function mde_private.ensure_profile(text,text,text,text) owner to mde_profile_writer;
revoke create on schema mde_private from mde_profile_writer;
