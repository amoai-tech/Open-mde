CREATE OR REPLACE FUNCTION mde_private.list_my_viewings (
  p_limit  integer DEFAULT 20,
  p_before timestamp with time zone DEFAULT NULL::timestamp with time zone
)
  RETURNS TABLE (
    viewing_id     uuid,
    apartment_id   uuid,
    scheduled_at   timestamp with time zone,
    showing_status text,
    lead_status    text,
    requested_at   timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SET search_path TO ''
  AS $function$
declare
  v_actor uuid := mde_private.business_actor_id();
begin
  if v_actor is null then
    raise exception 'Unauthenticated actor' using errcode = '28000';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'Invalid limit' using errcode = '22023';
  end if;
  if p_before is not null and not isfinite(p_before) then
    raise exception 'Invalid cursor' using errcode = '22023';
  end if;

  return query
  select s.id, s.apartment_id, s.scheduled_at, s.status, l.status, l.created_at
  from public.leads l
  join public.showings s on s.lead_id = l.id
  where l.user_id = v_actor
    and (p_before is null or s.created_at < p_before)
  order by s.created_at desc, s.id
  limit p_limit;
end;
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp with time zone) TO "mde_business_reader";

REVOKE ALL ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp with time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp with time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp with time zone) TO "postgres";
