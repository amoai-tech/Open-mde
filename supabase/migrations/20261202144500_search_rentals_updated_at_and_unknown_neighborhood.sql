-- Record version and honest unknown neighbourhood for the rental search.
--
-- Why: `search_rentals` returned no version, so every caller had to invent one; and the importer's
-- placeholder neighbourhood ("Location pending verification") was returned as if it were a real
-- area, which let an unknown location look like a grounded one.
--
-- The return type changes (one added column), so the function is replaced rather than altered.
-- Its ACL is restored exactly: EXECUTE to mde_rental_reader and postgres, nothing to PUBLIC —
-- a newly created function grants EXECUTE to PUBLIC by default.
--
-- Reversible: re-create the function without `a.updated_at`, selecting `n.name`, then re-apply the
-- same two grants. No table, row or relationship is touched; the 20 apartments that reference the
-- placeholder neighbourhood keep their foreign key.

drop function if exists mde_private.search_rentals(
  text, numeric, text, integer, boolean, integer
);

create function mde_private.search_rentals(
  p_neighborhood_slug text default null,
  p_max_monthly numeric default null,
  p_currency text default 'COP',
  p_min_bedrooms integer default null,
  p_furnished boolean default null,
  p_limit integer default 20
)
returns table (
  id uuid,
  title text,
  description text,
  neighborhood text,
  city text,
  bedrooms integer,
  bathrooms numeric,
  size_sqm numeric,
  furnished boolean,
  price_monthly numeric,
  currency text,
  amenities text[],
  pet_friendly boolean,
  latitude numeric,
  longitude numeric,
  source_url text,
  image_paths text[],
  updated_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $function$
begin
  if p_limit is null or p_limit not between 1 and 50
    or p_currency is null or p_currency !~ '^[A-Z]{3}$'
    or (p_max_monthly is not null and (p_max_monthly < 0 or p_max_monthly >= 'Infinity'::numeric))
    or (p_min_bedrooms is not null and p_min_bedrooms < 0)
    or (p_neighborhood_slug is not null and p_neighborhood_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$') then
    raise exception 'Invalid rental search parameters' using errcode = '22023';
  end if;
  return query
  select a.id, a.title, a.description,
    -- The importer stores a placeholder name, not an area. Return unknown as unknown.
    nullif(n.name, 'Location pending verification') as neighborhood,
    n.city,
    a.bedrooms, a.bathrooms, a.size_sqm, a.furnished, a.price_monthly,
    a.currency, a.amenities, a.pet_friendly, a.latitude, a.longitude, a.source_url,
    coalesce((select array_agg(i.storage_path order by i.sort_order, i.id)
      from public.rental_listing_images i where i.listing_id = a.id), array[]::text[]),
    -- Maintained by the apartments_updated_at trigger, so it is a real record version.
    a.updated_at
  from public.apartments a
  join public.neighborhoods n on n.id = a.neighborhood_id
  where (p_neighborhood_slug is null or n.slug = p_neighborhood_slug)
    and (p_max_monthly is null or (a.currency = p_currency and a.price_monthly <= p_max_monthly))
    and (p_min_bedrooms is null or a.bedrooms >= p_min_bedrooms)
    and (p_furnished is null or a.furnished = p_furnished)
  order by (a.currency = p_currency) desc nulls last, a.currency asc nulls last,
    a.price_monthly asc nulls last, a.id
  limit p_limit;
end;
$function$;

revoke all on function mde_private.search_rentals(
  text, numeric, text, integer, boolean, integer
) from public;

grant execute on function mde_private.search_rentals(
  text, numeric, text, integer, boolean, integer
) to mde_rental_reader;
