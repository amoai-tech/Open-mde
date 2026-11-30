-- Dedicated MDE business database only. The server verifies OpenBot before writing.
set lock_timeout = '5s';
set statement_timeout = '30s';

create role mde_identity_writer nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
create schema mde_identity;
revoke all on schema mde_identity from public, anon, authenticated, service_role;
grant usage on schema mde_identity to mde_identity_writer;

-- This is the canonical business profile ID, not a second login account.
-- Do not link by email or store credentials here.
create table mde_identity.profiles (
  id uuid primary key default gen_random_uuid(),
  issuer text not null check (length(issuer) between 1 and 512),
  subject text not null check (length(subject) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (issuer, subject)
);
alter table mde_identity.profiles enable row level security;
alter table mde_identity.profiles force row level security;
revoke all on mde_identity.profiles from public, anon, authenticated, service_role;
grant select (id, issuer, subject), insert (issuer, subject)
  on mde_identity.profiles to mde_identity_writer;
-- The private writer is a trusted service boundary, not an end-user role.
create policy identity_writer_select on mde_identity.profiles
  for select to mde_identity_writer using (true);
create policy identity_writer_insert on mde_identity.profiles
  for insert to mde_identity_writer with check (true);
