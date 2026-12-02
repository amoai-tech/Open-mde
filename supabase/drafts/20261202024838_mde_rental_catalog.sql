-- Rentals read slice. Depends on canonical profiles and neighborhoods drafts.
-- No historical import, client write grants, or commercial eligibility gates.
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table public.landlord_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete restrict,
  kind text not null check (btrim(kind) <> ''),
  display_name text not null check (btrim(display_name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at))
);

create table public.rental_listing_sources (
  id uuid primary key default gen_random_uuid(),
  source_key text not null unique check (source_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  base_url text check (base_url is null or base_url ~ '^https://[^[:space:]]+$'),
  created_at timestamptz not null default now()
);

create table public.apartments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  description text,
  neighborhood_id uuid not null references public.neighborhoods(id) on delete restrict,
  landlord_id uuid not null references public.landlord_profiles(id) on delete restrict,
  created_by uuid references public.profiles(id) on delete set null,
  bedrooms integer check (bedrooms >= 0),
  bathrooms numeric(4,1) check (bathrooms >= 0 and bathrooms < 'Infinity'::numeric),
  size_sqm numeric(10,2) check (size_sqm > 0 and size_sqm < 'Infinity'::numeric),
  furnished boolean,
  price_monthly numeric(12,2) check (price_monthly >= 0 and price_monthly < 'Infinity'::numeric),
  currency text check (currency ~ '^[A-Z]{3}$'),
  check (price_monthly is null or currency is not null),
  amenities text[],
  pet_friendly boolean,
  latitude numeric(10,7) check (latitude between -90 and 90),
  longitude numeric(10,7) check (longitude between -180 and 180),
  check ((latitude is null) = (longitude is null)),
  source_key text references public.rental_listing_sources(source_key) on delete restrict,
  source_listing_id text check (source_listing_id is null or btrim(source_listing_id) <> ''),
  source_url text check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  check (source_listing_id is null or source_key is not null),
  unique (source_key, source_listing_id),
  unique (source_url),
  -- All rows in this development catalog are intended for discovery by the
  -- dedicated search service. Keep private drafts/contacts outside it.
  -- No verified, freshness, moderation, ownership-document or publish gate.
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at))
);
create index apartments_search_budget on public.apartments
  (neighborhood_id, currency, price_monthly, id);
create index apartments_landlord on public.apartments(landlord_id);

create table public.rental_listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.apartments(id) on delete cascade,
  storage_path text not null check (btrim(storage_path) <> ''),
  source_url text check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  unique(listing_id, storage_path)
);
create index rental_listing_images_order on public.rental_listing_images(listing_id, sort_order, id);

create trigger apartments_updated_at before update on public.apartments
  for each row execute function public.mde_neighborhood_updated_at();
create trigger landlord_profiles_updated_at before update on public.landlord_profiles
  for each row execute function public.mde_neighborhood_updated_at();

alter table public.landlord_profiles enable row level security;
alter table public.rental_listing_sources enable row level security;
alter table public.apartments enable row level security;
alter table public.rental_listing_images enable row level security;
revoke all on public.landlord_profiles, public.rental_listing_sources,
  public.apartments, public.rental_listing_images from public, anon, authenticated, service_role;

-- A dedicated, private server role; never a public Data API role or customer identity.
-- Reject an existing role rather than accidentally inheriting old grants.
create role mde_rental_reader nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema public, mde_private to mde_rental_reader;
grant select (id, slug, name, city) on public.neighborhoods to mde_rental_reader;
create policy neighborhoods_rental_reader on public.neighborhoods
  for select to mde_rental_reader using (true);
grant select (id, title, description, neighborhood_id, bedrooms, bathrooms, size_sqm,
  furnished, price_monthly, currency, amenities, pet_friendly, latitude, longitude, source_url)
  on public.apartments to mde_rental_reader;
create policy apartments_rental_reader on public.apartments
  for select to mde_rental_reader using (true);
grant select (id, listing_id, storage_path, sort_order)
  on public.rental_listing_images to mde_rental_reader;
create policy rental_images_reader on public.rental_listing_images
  for select to mde_rental_reader using (true);

-- Single search owner; structured filters BEFORE ordering/limit. Unknown
-- values do not satisfy explicit filters. Return stored values, never guesses.
create function mde_private.search_rentals(
  p_neighborhood_slug text default null,
  p_max_monthly numeric default null,
  p_currency text default 'COP',
  p_min_bedrooms integer default null,
  p_furnished boolean default null,
  p_limit integer default 20
) returns table (
  id uuid, title text, description text, neighborhood text, city text,
  bedrooms integer, bathrooms numeric, size_sqm numeric, furnished boolean,
  price_monthly numeric, currency text, amenities text[], pet_friendly boolean,
  latitude numeric, longitude numeric, source_url text, image_paths text[]
)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_limit is null or p_limit not between 1 and 50
    or p_currency is null or p_currency !~ '^[A-Z]{3}$'
    or (p_max_monthly is not null and (p_max_monthly < 0 or p_max_monthly >= 'Infinity'::numeric))
    or (p_min_bedrooms is not null and p_min_bedrooms < 0)
    or (p_neighborhood_slug is not null and p_neighborhood_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$') then
    raise exception 'Invalid rental search parameters' using errcode = '22023';
  end if;
  return query
  select a.id, a.title, a.description, n.name, n.city,
    a.bedrooms, a.bathrooms, a.size_sqm, a.furnished, a.price_monthly,
    a.currency, a.amenities, a.pet_friendly, a.latitude, a.longitude, a.source_url,
    coalesce((select array_agg(i.storage_path order by i.sort_order, i.id)
      from public.rental_listing_images i where i.listing_id = a.id), array[]::text[])
  from public.apartments a
  join public.neighborhoods n on n.id = a.neighborhood_id
  where (p_neighborhood_slug is null or n.slug = p_neighborhood_slug)
    and (p_max_monthly is null or (a.currency = p_currency and a.price_monthly <= p_max_monthly))
    and (p_min_bedrooms is null or a.bedrooms >= p_min_bedrooms)
    and (p_furnished is null or a.furnished = p_furnished)
  order by (a.currency = p_currency) desc nulls last, a.currency asc nulls last, a.price_monthly asc nulls last, a.id
  limit p_limit;
end;
$$;
revoke all on function mde_private.search_rentals(text,numeric,text,integer,boolean,integer)
  from public, anon, authenticated, service_role;
grant execute on function mde_private.search_rentals(text,numeric,text,integer,boolean,integer)
  to mde_rental_reader;
