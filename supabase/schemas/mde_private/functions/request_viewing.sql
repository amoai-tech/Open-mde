CREATE OR REPLACE FUNCTION mde_private.request_viewing (
  p_actor_token  text,
  p_apartment_id uuid,
  p_scheduled_at timestamp with time zone,
  p_renter_notes text,
  p_key          text
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_actor      uuid;
  v_key        text;
  v_notes      text;
  v_hash       text;
  v_landlord   uuid;
  v_agent      uuid;
  v_stored_hash text;
  v_stored_response jsonb;
  v_completed  timestamp with time zone;
  v_lead_id    uuid;
  v_showing_id uuid;
  v_scheduled  timestamp with time zone;
  v_status     text;
  v_response   jsonb;
begin
  v_actor := mde_private.verify_actor_token(p_actor_token);
  if v_actor is null then
    raise exception 'Unauthenticated actor' using errcode = '28000';
  end if;
  perform set_config('mde.business_actor_id', v_actor::text, true);

  v_key := regexp_replace(coalesce(p_key, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_notes := nullif(
    regexp_replace(coalesce(p_renter_notes, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'),
    '');

  if length(v_key) not between 1 and 200 then
    raise exception 'Invalid request key' using errcode = '22023';
  end if;
  if p_scheduled_at is null or not isfinite(p_scheduled_at) then
    raise exception 'Invalid viewing time' using errcode = '22023';
  end if;
  if v_notes is not null and length(v_notes) > 2000 then
    raise exception 'Viewing notes too long' using errcode = '22023';
  end if;

  -- The hash is derived here from the normalized values that are persisted.
  v_hash := encode(sha256(convert_to(
    'v1|request_viewing|' || p_apartment_id::text || '|' ||
    to_char(p_scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' ||
    coalesce(v_notes, ''), 'UTF8')), 'hex');

  -- Reserve the receipt first: leads has a composite FK to this row.
  insert into public.idempotency_keys(actor_id, operation, key, request_hash)
  values (v_actor, 'request_viewing', v_key, v_hash)
  on conflict (actor_id, operation, key) do nothing;

  select request_hash, response, completed_at
  into v_stored_hash, v_stored_response, v_completed
  from public.idempotency_keys
  where actor_id = v_actor
    and operation = 'request_viewing'
    and key = v_key;

  if v_stored_hash is distinct from v_hash then
    raise exception 'Request key reused for a different viewing' using errcode = 'P0001';
  end if;

  -- A completed receipt replays before any new-write validation, so a retry
  -- after the requested time still returns the original outcome.
  if v_completed is not null then
    return coalesce(v_stored_response, '{}'::jsonb)
      || jsonb_build_object('idempotent_replay', true);
  end if;

  if p_scheduled_at <= clock_timestamp() then
    raise exception 'Invalid viewing time' using errcode = '22023';
  end if;

  -- A plain read: the composite FK on (apartment_id, landlord_id) rejects the
  -- insert if the pair changed. Do not grant apartments UPDATE just to lock.
  select a.landlord_id into v_landlord
  from public.apartments a
  where a.id = p_apartment_id;

  if v_landlord is null then
    raise exception 'Apartment not found' using errcode = 'P0002';
  end if;

  select lp.user_id into v_agent
  from public.landlord_profiles lp
  where lp.id = v_landlord;

  if v_agent is null then
    raise exception 'Listing has no assigned broker' using errcode = 'P0001';
  end if;

  -- The assigned user must be able to see the lead under the reader policy.
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = v_agent
      and r.role in ('broker', 'owner')
      and r.revoked_at is null
      and (r.expires_at is null or r.expires_at > now())
  ) then
    raise exception 'Listing broker has no active role' using errcode = 'MDE05';
  end if;

  insert into public.leads(
    user_id, apartment_id, landlord_id, assigned_agent_id, partner_id,
    source, status, request_operation, idempotency_key
  )
  values (
    v_actor, p_apartment_id, v_landlord, v_agent, null,
    'ask_mde', 'new', 'request_viewing', v_key
  )
  returning id into v_lead_id;

  insert into public.showings(lead_id, apartment_id, scheduled_at, status, renter_notes)
  values (v_lead_id, p_apartment_id, p_scheduled_at, 'requested', v_notes)
  returning id, scheduled_at, status into v_showing_id, v_scheduled, v_status;

  v_response := jsonb_build_object(
    'lead_id', v_lead_id,
    'showing_id', v_showing_id,
    'apartment_id', p_apartment_id,
    'scheduled_at', v_scheduled,
    'status', v_status
  );

  update public.idempotency_keys
  set response = v_response, completed_at = clock_timestamp()
  where actor_id = v_actor
    and operation = 'request_viewing'
    and key = v_key;

  return v_response || jsonb_build_object('idempotent_replay', false);
end;
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp with time zone, text, text) TO "mde_business_login";

GRANT EXECUTE ON FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp with time zone, text, text) TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp with time zone, text, text) FROM PUBLIC;

-- A restricted function owner needs temporary schema CREATE to receive ownership.
grant create on schema mde_private to mde_business_writer;
ALTER FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp with time zone, text, text) OWNER TO "mde_business_writer";
revoke create on schema mde_private from mde_business_writer;
