-- Operator-only, reviewed DML. Never run as a browser, agent or runtime role.
-- The issuer and subject must come from a verified native MDE login, not email lookup.
-- Caller must independently verify the connection target and actual native identity.
\set ON_ERROR_STOP on
begin;
select set_config('mde.bootstrap_issuer', :'owner_issuer', true),
       set_config('mde.bootstrap_subject', :'owner_subject', true),
       set_config('mde.bootstrap_email', :'owner_email', true) \gset
do $$
declare
  p public.profiles%rowtype;
  l public.landlord_profiles%rowtype;
  b public.partners%rowtype;
  member_role text;
begin
  if session_user <> 'postgres' or current_user <> 'postgres' then
    raise exception 'Verified operator connection required' using errcode='42501';
  end if;
  -- Serialize the initial owner bootstrap and reject conflicting existing records.
  lock table public.landlord_profiles, public.partners, public.partner_members, public.user_roles in share row exclusive mode;
  select * into strict p from public.profiles
    where identity_issuer=current_setting('mde.bootstrap_issuer')
      and identity_subject=current_setting('mde.bootstrap_subject')
      and email=current_setting('mde.bootstrap_email')
    for update;
  if not exists (
    select 1 from mde_private.profile_provision_audit a
    join mde_private.profile_issuers i on i.runtime_login=a.runtime_login
    where a.profile_id=p.id and i.issuer=p.identity_issuer
  ) then
    raise exception 'Native profile provisioning receipt required' using errcode='42501';
  end if;
  if exists(select 1 from public.landlord_profiles where display_name='MDE AI' and user_id<>p.id)
     or exists(select 1 from public.partners where display_name='MDE AI' and profile_id<>p.id) then
    raise exception 'MDE owner already linked to a different identity';
  end if;
  select * into l from public.landlord_profiles where user_id=p.id;
  if not found then
    insert into public.landlord_profiles(user_id,kind,display_name)
      values(p.id,'agency','MDE AI') returning * into l;
  elsif l.kind <> 'agency' or l.display_name <> 'MDE AI' then
    raise exception 'Conflicting landlord record; reconcile explicitly';
  end if;
  if exists(select 1 from public.partners where profile_id=p.id and display_name='MDE AI'
    and landlord_profile_id is distinct from l.id) then
    raise exception 'Conflicting MDE partner record';
  end if;
  select * into b from public.partners where landlord_profile_id=l.id;
  if not found then
    insert into public.partners(profile_id,landlord_profile_id,type,display_name)
      values(p.id,l.id,'agency','MDE AI') returning * into b;
  elsif b.profile_id<>p.id or b.type<>'agency' or b.display_name<>'MDE AI' then
    raise exception 'Conflicting partner record; reconcile explicitly';
  end if;
  select role into member_role from public.partner_members where partner_id=b.id and profile_id=p.id;
  if not found then
    insert into public.partner_members(partner_id,profile_id,role) values(b.id,p.id,'owner');
  elsif member_role <> 'owner' then
    raise exception 'Existing membership role differs; explicit role change required';
  end if;
  if exists(select 1 from public.user_roles where user_id=p.id and role='owner'
    and (revoked_at is not null or expires_at is not null)) then
    raise exception 'Existing owner grant is revoked or time-limited; explicit role change required';
  end if;
  -- Initial owner grant uses the existing restricted postgres maintenance audit
  -- pathway. It never grants super_admin and never restores a revoked grant.
  perform set_config('mde.role_actor_id','',true);
  perform set_config('mde.role_maintenance','on',true);
  insert into public.user_roles(user_id,role) values(p.id,'owner')
    on conflict(user_id,role) do nothing;
  perform set_config('mde.role_maintenance','off',true);
end $$;
commit;
