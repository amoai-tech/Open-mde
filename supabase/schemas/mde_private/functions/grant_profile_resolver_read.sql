-- The actor resolver runs as mde_profile_writer and reads only the canonical mapping columns.
-- Without this grant it sees no rows under RLS and every verified actor would look unknown.
grant select (id, identity_issuer, identity_subject)
  on public.profiles to mde_profile_writer;


