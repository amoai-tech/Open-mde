-- One permissive SELECT policy for the profile writer: the actor-scoped provisioner
-- path OR the native issuer used by the read-only actor resolver. Two permissive
-- policies for the same role/action are flagged by the performance advisor.
drop policy if exists "profile_writer_select" on public.profiles;
drop policy if exists profiles_profile_writer_select on public.profiles;
create policy "profile_writer_select" on public.profiles
  for select to mde_profile_writer
  using (
    (
      identity_issuer = current_setting('mde.actor_issuer', true)
      and identity_subject = current_setting('mde.actor_subject', true)
    )
    or identity_issuer = 'mde-native-development'
  );
