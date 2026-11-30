-- Draft identity foundation: do not deploy before SAN-1760 actor transport is proven.
set lock_timeout = '5s';
set statement_timeout = '30s';

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  identity_issuer text not null check (length(identity_issuer) between 1 and 256),
  identity_subject text not null check (length(identity_subject) between 1 and 512),
  email text not null check (length(email) between 1 and 320),
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (identity_issuer, identity_subject)
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated, service_role;

-- Intentionally unavailable to Data API roles. A separately reviewed, least-privileged
-- runtime role will be granted access only when the trusted actor transport is proven.
create schema mde_private;
revoke all on schema mde_private from public, anon, authenticated, service_role;
create function mde_private.ensure_profile(p_issuer text, p_subject text, p_email text, p_name text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  insert into public.profiles (identity_issuer, identity_subject, email, full_name)
  values (p_issuer, p_subject, p_email, p_name)
  on conflict (identity_issuer, identity_subject) do update
    set updated_at = pg_catalog.now()
  returning id;
$$;
revoke all on function mde_private.ensure_profile(text,text,text,text) from public, anon, authenticated, service_role;
