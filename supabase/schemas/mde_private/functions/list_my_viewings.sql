CREATE OR REPLACE FUNCTION mde_private.list_my_viewings (
  p_actor_token text,
  p_limit       integer DEFAULT 20,
  p_before_at   timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_before_id   uuid DEFAULT NULL::uuid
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
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_actor uuid;
begin
  v_actor := mde_private.verify_actor_token(p_actor_token);
  if v_actor is null then
    raise exception 'Unauthenticated actor' using errcode = '28000';
  end if;
  perform set_config('mde.business_actor_id', v_actor::text, true);

  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'Invalid limit' using errcode = '22023';
  end if;
  if (p_before_at is null) <> (p_before_id is null) then
    raise exception 'Both cursor fields are required' using errcode = '22023';
  end if;
  if p_before_at is not null and not isfinite(p_before_at) then
    raise exception 'Invalid cursor' using errcode = '22023';
  end if;

  return query
  select s.id, s.apartment_id, s.scheduled_at, s.status, l.status, l.created_at
  from public.leads l
  join public.showings s on s.lead_id = l.id
  where l.user_id = v_actor
    and (
      p_before_at is null
      or (l.created_at, s.id) < (p_before_at, p_before_id)
    )
  order by l.created_at desc, s.id desc
  limit p_limit;
end;
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp with time zone, uuid) TO "mde_business_login";

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp with time zone, uuid) TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp with time zone, uuid) FROM PUBLIC;

-- A restricted function owner needs temporary schema CREATE to receive ownership.
do $$
begin
  execute 'grant create on schema mde_private to mde_business_writer';
  execute 'alter function "mde_private"."list_my_viewings"(text, integer, timestamp with time zone, uuid) owner to mde_business_writer';
  execute 'revoke create on schema mde_private from mde_business_writer';
exception when others then
  execute 'revoke create on schema mde_private from mde_business_writer';
  raise;
end $$;
