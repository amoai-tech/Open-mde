CREATE OR REPLACE FUNCTION mde_private.search_rentals (
  p_neighborhood_slug text    DEFAULT NULL::text,
  p_max_monthly       numeric DEFAULT NULL::numeric,
  p_currency          text    DEFAULT 'COP'::text,
  p_min_bedrooms      integer DEFAULT NULL::integer,
  p_furnished         boolean DEFAULT NULL::boolean,
  p_limit             integer DEFAULT 20
)
  RETURNS TABLE (
    id            uuid,
    title         text,
    description   text,
    neighborhood  text,
    city          text,
    bedrooms      integer,
    bathrooms     numeric,
    size_sqm      numeric,
    furnished     boolean,
    price_monthly numeric,
    currency      text,
    amenities     text[],
    pet_friendly  boolean,
    latitude      numeric,
    longitude     numeric,
    source_url    text,
    image_paths   text[],
    updated_at    timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SET search_path TO ''
  AS $function$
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
    nullif(n.name, 'Location pending verification') as neighborhood, n.city,
    a.bedrooms, a.bathrooms, a.size_sqm, a.furnished, a.price_monthly,
    a.currency, a.amenities, a.pet_friendly, a.latitude, a.longitude, a.source_url,
    coalesce((select array_agg(i.storage_path order by i.sort_order, i.id)
      from public.rental_listing_images i where i.listing_id = a.id), array[]::text[]),
    a.updated_at
  from public.apartments a
  join public.neighborhoods n on n.id = a.neighborhood_id
  where (p_neighborhood_slug is null or n.slug = p_neighborhood_slug)
    and (p_max_monthly is null or (a.currency = p_currency and a.price_monthly <= p_max_monthly))
    and (p_min_bedrooms is null or a.bedrooms >= p_min_bedrooms)
    and (p_furnished is null or a.furnished = p_furnished)
  order by (a.currency = p_currency) desc nulls last, a.currency asc nulls last, a.price_monthly asc nulls last, a.id
  limit p_limit;
end;
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) TO "mde_rental_reader";

REVOKE ALL ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) TO "postgres";
