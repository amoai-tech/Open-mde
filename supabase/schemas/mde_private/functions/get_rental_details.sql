CREATE OR REPLACE FUNCTION mde_private.get_rental_details(p_id uuid)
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
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select a.id, a.title, a.description,
    nullif(n.name, 'Location pending verification') as neighborhood, n.city,
    a.bedrooms, a.bathrooms, a.size_sqm, a.furnished, a.price_monthly,
    a.currency, a.amenities, a.pet_friendly, a.latitude, a.longitude, a.source_url,
    coalesce((select array_agg(i.storage_path order by i.sort_order, i.id)
      from public.rental_listing_images i where i.listing_id = a.id), array[]::text[]),
    a.updated_at
  from public.apartments a
  join public.neighborhoods n on n.id = a.neighborhood_id
  where a.id = p_id;
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."get_rental_details"(uuid) TO "mde_rental_reader";

REVOKE ALL ON FUNCTION "mde_private"."get_rental_details"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."get_rental_details"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."get_rental_details"(uuid) TO "postgres";
