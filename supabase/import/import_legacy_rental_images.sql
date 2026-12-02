-- SAN-1777: import the 500 legacy rental photo references after byte staging.
-- Source: zkwcbyxiwklihegjhuql/public.rental_listing_images, read-only capture 2026-12-02.
-- Source SHA-256: 96d085e3631d265d471d228bb31f1832649d3c6f4cc6a99c99e788138c3bb5bb
-- Target payload SHA-256: 2f38edcd5aa4ebe298fad48a01e4c14c550283dc415f476def467f9f7d3c01b7
-- 464 paths live in listing-photos; 36 legacy rows carry the partner-assets bucket
-- prefix and are staged into listing-photos at the path after that prefix. IDs,
-- listing ids, sort order and source URLs are preserved. The storage metadata guard aborts
-- before a single row is committed when any referenced object is missing.
-- Repeat execution is a no-op; a changed existing row aborts the whole transaction.
\set ON_ERROR_STOP on
begin;
set local lock_timeout = '10s';
set local statement_timeout = '120s';
select set_config('mde.import_issuer', :'owner_issuer', true),
       set_config('mde.import_subject', :'owner_subject', true),
       set_config('mde.import_email', :'owner_email', true) \gset
-- PRIVATE_PAYLOAD


do $import$
declare
  matched integer;
  owner_landlord uuid;
  photos constant jsonb := current_setting('mde.import_payload')::jsonb;
begin
  if session_user <> 'postgres' or current_user <> 'postgres' then
    raise exception 'Verified operator connection required' using errcode='42501';
  end if;
  lock table public.landlord_profiles, public.partners, public.partner_members, public.user_roles
    in share row exclusive mode;
  select l.id into strict owner_landlord
    from public.landlord_profiles l
    join public.profiles p on p.id=l.user_id
    join public.partners b on b.landlord_profile_id=l.id and b.profile_id=p.id
    join public.partner_members m on m.partner_id=b.id and m.profile_id=p.id and m.role='owner'
    join public.user_roles r on r.user_id=p.id and r.role='owner'
      and r.revoked_at is null and r.expires_at is null
    where l.display_name='MDE AI' and l.kind='agency'
      and b.display_name='MDE AI' and b.type='agency'
      and p.identity_issuer=current_setting('mde.import_issuer')
      and p.identity_subject=current_setting('mde.import_subject')
      and p.email=current_setting('mde.import_email')
      and exists (select 1 from mde_private.profile_provision_audit a
        join mde_private.profile_issuers i on i.runtime_login=a.runtime_login
        where a.profile_id=p.id and i.issuer=p.identity_issuer);
  lock table public.apartments, public.rental_listing_images in share row exclusive mode;

  if (select count(*) from jsonb_to_recordset(photos) as p(listing_id uuid)
      where not exists (select 1 from public.apartments a where a.id = p.listing_id and a.landlord_id=owner_landlord)) <> 0 then
    raise exception 'SAN-1777 photo references a missing apartment' using errcode = 'P0001';
  end if;

  if to_regclass('storage.objects') is null then
    raise exception 'Storage catalog required' using errcode='P0001';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(photos) as p(storage_path text)
    where not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'listing-photos' and o.name = p.storage_path)
  ) then
    raise exception 'SAN-1777 storage objects are not registered for every photo reference'
      using errcode = 'P0001';
  end if;

  insert into public.rental_listing_images (
    id, listing_id, storage_path, source_url, sort_order, created_at
  )
  select p.id, p.listing_id, p.storage_path, p.source_url, p.sort_order, p.created_at
  from jsonb_to_recordset(photos) as p(
    id uuid, listing_id uuid, storage_path text, source_url text, sort_order integer,
    created_at timestamptz)
  on conflict (id) do nothing;

  select count(*) into matched
  from jsonb_to_recordset(photos) as p(
    id uuid, listing_id uuid, storage_path text, source_url text, sort_order integer,
    created_at timestamptz)
  join public.rental_listing_images i on i.id = p.id
  where (i.listing_id, i.storage_path, i.source_url, i.sort_order, i.created_at)
    is distinct from (p.listing_id, p.storage_path, p.source_url, p.sort_order, p.created_at);
  if matched <> 0 then
    raise exception 'SAN-1777 % existing photo rows differ from the reviewed snapshot', matched
      using errcode = 'P0001';
  end if;
  select count(*) into matched from public.rental_listing_images where id in (
    select id from jsonb_to_recordset(photos) as p(id uuid));
  if matched <> 500 then
    raise exception 'SAN-1777 expected 500 imported photo references, found %', matched
      using errcode = 'P0001';
  end if;
end
$import$;
commit;
