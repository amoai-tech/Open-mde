-- Scope the resolver's read policy to the one native issuer instead of every profile.
-- `using (true)` is flagged by the RLS advisor and grants more breadth than the resolver needs.
drop policy if exists profiles_profile_writer_select on public.profiles;
create policy profiles_profile_writer_select on public.profiles
  for select to mde_profile_writer
  using (identity_issuer = 'mde-native-development');
