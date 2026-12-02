CREATE OR REPLACE FUNCTION public.mde_neighborhood_updated_at()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  if not isfinite(old.updated_at) then
    raise exception 'Invalid previous update timestamp' using errcode = '22023';
  end if;
  new.updated_at := greatest(old.updated_at + interval '1 microsecond', pg_catalog.clock_timestamp());
  return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."mde_neighborhood_updated_at"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."mde_neighborhood_updated_at"() TO "postgres";

REVOKE ALL ON FUNCTION "public"."mde_neighborhood_updated_at"() FROM PUBLIC, "anon", "authenticated", "service_role";
