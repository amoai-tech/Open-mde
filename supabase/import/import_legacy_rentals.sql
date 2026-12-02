-- SAN-1777: import the 45 selected legacy development rentals.
-- Source: zkwcbyxiwklihegjhuql/public.apartments, read-only capture 2026-12-02.
-- Source SHA-256: c4e5d67a43a466b9f9003d1f4ba09e5b938bc22a49a5ee1df22dff387a669e7d
-- Target payload SHA-256: 8f557ea4807791c7b8bd7b2d5948b82c2eeff2915aacec74cba94584d9b757b5
-- Original UUIDs, prices, currencies, coordinates, reconciled source IDs, URLs and
-- timestamps are preserved. Original landlord references remain in restricted source evidence: every
-- selected listing is owned by the one canonical MDE AI agency landlord created
-- by bootstrap_mde_owner.sql. No profiles, leads, showings or roles are imported.
-- Unknown or non-canonical location labels are attached to one explicit
-- "Location pending verification" reference row, never to an invented neighborhood.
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
  owner_landlord uuid;
  matched integer;
  snapshot constant jsonb := current_setting('mde.import_payload')::jsonb;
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
  lock table public.apartments, public.neighborhoods, public.rental_listing_sources
    in share row exclusive mode;
  perform set_config('mde.import_owner_landlord', owner_landlord::text, true);

  -- Explicit unknown-location reference row: not a real barrio, not a map pin.
  if exists (
    select 1 from public.neighborhoods
    where id = '20000000-0000-4000-8000-0000000000ff' or slug = 'location-pending-verification'
  ) and not exists (
    select 1 from public.neighborhoods
    where id = '20000000-0000-4000-8000-0000000000ff' and slug = 'location-pending-verification'
      and name = 'Location pending verification' and city = 'Medellín'
  ) then
    raise exception 'SAN-1777 pending-location row conflicts with an existing neighborhood'
      using errcode = 'P0001';
  end if;
  insert into public.neighborhoods (id, slug, name, city, metadata)
  values ('20000000-0000-4000-8000-0000000000ff', 'location-pending-verification', 'Location pending verification', 'Medellín',
    jsonb_build_object('unmapped', true, 'city_verified', false,
      'reason', 'legacy location label has no canonical MDE neighborhood match',
      'source', 'SAN-1777'))
  on conflict (id) do nothing;

  insert into public.rental_listing_sources (source_key, base_url) values
    ('fincaraiz','https://www.fincaraiz.com.co'),
    ('rentberry','https://rentberry.com'),
    ('zitios','https://zitios.com.co'),
    ('mercadolibre','https://apartamento.mercadolibre.com.co'),
    ('ciencuadras','https://www.ciencuadras.com'),
    ('mde-development-seed',null),
    ('mde-development-manual',null)
  on conflict (source_key) do nothing;
  if exists (
    select 1 from public.rental_listing_sources e
    join (values ('fincaraiz','https://www.fincaraiz.com.co'),('rentberry','https://rentberry.com'),
      ('zitios','https://zitios.com.co'),('mercadolibre','https://apartamento.mercadolibre.com.co'),
      ('ciencuadras','https://www.ciencuadras.com'),('mde-development-seed',null),
      ('mde-development-manual',null)) v(key,url) on v.key = e.source_key
    where e.base_url is distinct from v.url
  ) then
    raise exception 'SAN-1777 listing source registry conflicts with existing rows'
      using errcode = 'P0001';
  end if;

  insert into public.apartments (
    id, title, description, neighborhood_id, landlord_id, created_by,
    bedrooms, bathrooms, size_sqm, furnished, price_monthly, currency, amenities,
    pet_friendly, latitude, longitude, source_key, source_listing_id, source_url,
    created_at, updated_at
  )
  select s.id, s.title, s.description, s.neighborhood_id,
    current_setting('mde.import_owner_landlord')::uuid, null,
    s.bedrooms, s.bathrooms, s.size_sqm, s.furnished, s.price_monthly, s.currency,
    s.amenities, s.pet_friendly, s.latitude, s.longitude, s.source_key,
    s.source_listing_id, s.source_url, s.created_at, s.updated_at
  from jsonb_to_recordset(snapshot) as s(
    id uuid, title text, description text, neighborhood_id uuid, bedrooms integer,
    bathrooms numeric, size_sqm numeric, furnished boolean, price_monthly numeric,
    currency text, amenities text[], pet_friendly boolean, latitude numeric,
    longitude numeric, source_key text, source_listing_id text, source_url text,
    created_at timestamptz, updated_at timestamptz)
  on conflict (id) do nothing;

  select count(*) into matched
  from jsonb_to_recordset(snapshot) as s(
    id uuid, title text, description text, neighborhood_id uuid, bedrooms integer,
    bathrooms numeric, size_sqm numeric, furnished boolean, price_monthly numeric,
    currency text, amenities text[], pet_friendly boolean, latitude numeric,
    longitude numeric, source_key text, source_listing_id text, source_url text,
    created_at timestamptz, updated_at timestamptz)
  join public.apartments a on a.id = s.id
  where a.landlord_id is distinct from owner_landlord or a.created_by is not null
    or (a.title, a.description, a.neighborhood_id, a.bedrooms, a.bathrooms,
         a.size_sqm, a.furnished, a.price_monthly, a.currency, a.amenities,
         a.pet_friendly, a.latitude, a.longitude, a.source_key, a.source_listing_id,
         a.source_url, a.created_at, a.updated_at)
    is distinct from
        (s.title, s.description, s.neighborhood_id, s.bedrooms, s.bathrooms,
         s.size_sqm, s.furnished, s.price_monthly, s.currency, s.amenities,
         s.pet_friendly, s.latitude, s.longitude, s.source_key, s.source_listing_id,
         s.source_url, s.created_at, s.updated_at);
  if matched <> 0 then
    raise exception 'SAN-1777 % existing apartment rows differ from the reviewed snapshot', matched
      using errcode = 'P0001';
  end if;
  select count(*) into matched from public.apartments where id in (
    select id from jsonb_to_recordset(snapshot) as s(id uuid));
  if matched <> 45 then
    raise exception 'SAN-1777 expected 45 imported apartments, found %', matched
      using errcode = 'P0001';
  end if;
end
$import$;
commit;
