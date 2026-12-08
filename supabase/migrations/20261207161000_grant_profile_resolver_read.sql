-- The actor resolver runs as mde_profile_writer and reads only the canonical mapping columns.
-- Without this grant it sees no rows under RLS and every verified actor would look unknown.
grant select (id, identity_issuer, identity_subject)
  on public.profiles to mde_profile_writer;

drop policy if exists profiles_profile_writer_select on public.profiles;
create policy profiles_profile_writer_select on public.profiles
  for select to mde_profile_writer using (true);
