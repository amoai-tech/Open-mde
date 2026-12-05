SET local check_function_bodies = off;

DROP POLICY "leads_business_self" ON "public"."leads";

ALTER TABLE "public"."leads"
  ADD COLUMN "assigned_partner_id" uuid;

ALTER TABLE "public"."leads"
  ADD COLUMN "assigned_member_profile_id" uuid;

ALTER TABLE "public"."partner_members"
  ADD COLUMN "revoked_at" timestamp WITH time zone;

CREATE OR REPLACE FUNCTION mde_private.get_rental_details (
  p_id uuid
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

CREATE OR REPLACE FUNCTION mde_private.list_my_viewings (
  p_limit  integer                  DEFAULT 20,
  p_before timestamp with time zone DEFAULT NULL::timestamp WITH time zone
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

CREATE OR REPLACE FUNCTION mde_private.request_viewing (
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
  v_actor      uuid := mde_private.business_actor_id();
  v_key        text := btrim(p_key);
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
  if v_actor is null then
    raise exception 'Unauthenticated actor' using errcode = '28000';
  end if;
  if v_key is null or length(v_key) not between 1 and 200 then
    raise exception 'Invalid request key' using errcode = '22023';
  end if;
  if p_scheduled_at is null or not isfinite(p_scheduled_at) then
    raise exception 'Invalid viewing time' using errcode = '22023';
  end if;
  if p_renter_notes is not null and length(p_renter_notes) > 2000 then
    raise exception 'Viewing notes too long' using errcode = '22023';
  end if;

  -- The hash is derived here, never accepted from the caller. Two equivalent
  -- offsets for the same instant normalize to the same UTC string.
  v_hash := encode(sha256(convert_to(
    'v1|request_viewing|' || p_apartment_id::text || '|' ||
    to_char(p_scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' ||
    coalesce(btrim(p_renter_notes), ''), 'UTF8')), 'hex');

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

  if v_completed is not null then
    return coalesce(v_stored_response, '{}'::jsonb)
      || jsonb_build_object('idempotent_replay', true);
  end if;

  -- Only a new write needs a future time. A retry after the requested time
  -- has passed still returns the original receipt above.
  if p_scheduled_at <= clock_timestamp() then
    raise exception 'Invalid viewing time' using errcode = '22023';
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
  values (v_lead_id, p_apartment_id, p_scheduled_at, 'requested', p_renter_notes)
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

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_assigned_member_fkey" FOREIGN KEY (assigned_partner_id, assigned_member_profile_id) REFERENCES public.partner_members(partner_id, profile_id)
    ON DELETE RESTRICT;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_assigned_member_pair" CHECK (((assigned_partner_id IS NULL) = (assigned_member_profile_id IS NULL)));

ALTER TABLE "public"."partner_members"
  ADD CONSTRAINT "partner_members_revoked_check" CHECK (((revoked_at IS NULL) OR (revoked_at >= created_at)));

CREATE INDEX leads_assigned_member ON public.leads USING btree (assigned_partner_id, assigned_member_profile_id);

CREATE POLICY "apartments_writer_lookup" ON "public"."apartments"
  FOR SELECT
  TO "mde_business_writer"
  USING (true);

CREATE POLICY "idempotency_writer_insert" ON "public"."idempotency_keys"
  FOR INSERT
  TO "mde_business_writer"
  WITH CHECK ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "idempotency_writer_select" ON "public"."idempotency_keys"
  FOR SELECT
  TO "mde_business_writer"
  USING ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "idempotency_writer_update" ON "public"."idempotency_keys"
  FOR UPDATE
  TO "mde_business_writer"
  USING ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)))
  WITH CHECK ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "landlord_profiles_writer_lookup" ON "public"."landlord_profiles"
  FOR SELECT
  TO "mde_business_writer"
  USING (true);

CREATE POLICY "leads_business_self" ON "public"."leads"
  FOR SELECT
  TO "mde_business_reader"
  USING
    (((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) OR ((assigned_agent_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND
    (EXISTS ( SELECT 1
   FROM public.user_roles r
  WHERE
    ((r.user_id = leads.assigned_agent_id) AND (r.role = ANY (ARRAY['broker'::text, 'owner'::text])) AND (r.revoked_at IS NULL) AND ((r.expires_at IS NULL) OR (r.expires_at >
    now())))))) OR ((assigned_member_profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND (EXISTS ( SELECT 1
   FROM public.partner_members m
  WHERE ((m.partner_id = leads.assigned_partner_id) AND (m.profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND (m.revoked_at IS NULL)))))));

CREATE POLICY "leads_writer_insert" ON "public"."leads"
  FOR INSERT
  TO "mde_business_writer"
  WITH CHECK ((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "leads_writer_select" ON "public"."leads"
  FOR SELECT
  TO "mde_business_writer"
  USING ((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "showings_writer_insert" ON "public"."showings"
  FOR INSERT
  TO "mde_business_writer"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.leads l
  WHERE ((l.id = showings.lead_id) AND (l.user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id))))));

CREATE POLICY "showings_writer_select" ON "public"."showings"
  FOR SELECT
  TO "mde_business_writer"
  USING ((EXISTS ( SELECT 1
   FROM public.leads l
  WHERE ((l.id = showings.lead_id) AND (l.user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id))))));

REVOKE ALL ON FUNCTION "mde_private"."business_actor_id"() FROM "mde_business_writer";

GRANT EXECUTE ON FUNCTION "mde_private"."business_actor_id"() TO "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."get_rental_details"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."get_rental_details"(uuid) TO "mde_rental_reader";

REVOKE ALL ON FUNCTION "mde_private"."get_rental_details"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."get_rental_details"(uuid) TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp WITH time zone) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp WITH time zone) TO "mde_business_reader";

REVOKE ALL ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(integer, timestamp WITH time zone) TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."request_viewing"(uuid, timestamp WITH time zone, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."request_viewing"(uuid, timestamp WITH time zone, text, text) TO "mde_business_login";

REVOKE ALL ON FUNCTION "mde_private"."request_viewing"(uuid, timestamp WITH time zone, text, text) FROM "mde_business_writer";

GRANT EXECUTE ON FUNCTION "mde_private"."request_viewing"(uuid, timestamp WITH time zone, text, text) TO "mde_business_writer";

-- Ordering correction (same documented pattern as ensure_profile): transfer
-- ownership after the function ACL statements, then remove the temporary
-- schema CREATE. The final state has USAGE only.
GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_writer";
GRANT CREATE ON SCHEMA "mde_private" TO "mde_business_writer";
ALTER FUNCTION "mde_private"."request_viewing"(uuid, timestamp WITH time zone, text, text) OWNER TO "mde_business_writer";
REVOKE CREATE ON SCHEMA "mde_private" FROM "mde_business_writer";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_business_login";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_login";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_business_writer";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_writer";

REVOKE ALL ("id") ON TABLE "public"."apartments" FROM "mde_business_writer";

GRANT SELECT ("id") ON TABLE "public"."apartments" TO "mde_business_writer";

REVOKE ALL ("landlord_id") ON TABLE "public"."apartments" FROM "mde_business_writer";

GRANT SELECT ("landlord_id") ON TABLE "public"."apartments" TO "mde_business_writer";

REVOKE ALL ("actor_id") ON TABLE "public"."idempotency_keys" FROM "mde_business_writer";

GRANT INSERT ("actor_id"), SELECT ("actor_id") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

REVOKE ALL ("completed_at") ON TABLE "public"."idempotency_keys" FROM "mde_business_writer";

GRANT SELECT ("completed_at"), UPDATE ("completed_at") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

REVOKE ALL ("key") ON TABLE "public"."idempotency_keys" FROM "mde_business_writer";

GRANT INSERT ("key"), SELECT ("key") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

REVOKE ALL ("operation") ON TABLE "public"."idempotency_keys" FROM "mde_business_writer";

GRANT INSERT ("operation"), SELECT ("operation") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

REVOKE ALL ("request_hash") ON TABLE "public"."idempotency_keys" FROM "mde_business_writer";

GRANT INSERT ("request_hash"), SELECT ("request_hash") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

REVOKE ALL ("response") ON TABLE "public"."idempotency_keys" FROM "mde_business_writer";

GRANT SELECT ("response"), UPDATE ("response") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

REVOKE ALL ("id") ON TABLE "public"."landlord_profiles" FROM "mde_business_writer";

GRANT SELECT ("id") ON TABLE "public"."landlord_profiles" TO "mde_business_writer";

REVOKE ALL ("user_id") ON TABLE "public"."landlord_profiles" FROM "mde_business_writer";

GRANT SELECT ("user_id") ON TABLE "public"."landlord_profiles" TO "mde_business_writer";

REVOKE ALL ("assigned_member_profile_id") ON TABLE "public"."leads" FROM "mde_business_reader";

GRANT SELECT ("assigned_member_profile_id") ON TABLE "public"."leads" TO "mde_business_reader";

REVOKE ALL ("assigned_partner_id") ON TABLE "public"."leads" FROM "mde_business_reader";

GRANT SELECT ("assigned_partner_id") ON TABLE "public"."leads" TO "mde_business_reader";

REVOKE ALL ("apartment_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("apartment_id"), SELECT ("apartment_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("assigned_agent_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("assigned_agent_id"), SELECT ("assigned_agent_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("idempotency_key") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("idempotency_key") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT SELECT ("id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("landlord_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("landlord_id"), SELECT ("landlord_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("partner_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("partner_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("request_operation") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("request_operation") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("source") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("source") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("status") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("status"), SELECT ("status") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("user_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("user_id"), SELECT ("user_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("revoked_at") ON TABLE "public"."partner_members" FROM "mde_business_reader";

GRANT SELECT ("revoked_at") ON TABLE "public"."partner_members" TO "mde_business_reader";

REVOKE ALL ("apartment_id") ON TABLE "public"."showings" FROM "mde_business_writer";

GRANT INSERT ("apartment_id"), SELECT ("apartment_id") ON TABLE "public"."showings" TO "mde_business_writer";

REVOKE ALL ("id") ON TABLE "public"."showings" FROM "mde_business_writer";

GRANT SELECT ("id") ON TABLE "public"."showings" TO "mde_business_writer";

REVOKE ALL ("lead_id") ON TABLE "public"."showings" FROM "mde_business_writer";

GRANT INSERT ("lead_id"), SELECT ("lead_id") ON TABLE "public"."showings" TO "mde_business_writer";

REVOKE ALL ("renter_notes") ON TABLE "public"."showings" FROM "mde_business_writer";

GRANT INSERT ("renter_notes") ON TABLE "public"."showings" TO "mde_business_writer";

REVOKE ALL ("scheduled_at") ON TABLE "public"."showings" FROM "mde_business_writer";

GRANT INSERT ("scheduled_at"), SELECT ("scheduled_at") ON TABLE "public"."showings" TO "mde_business_writer";

REVOKE ALL ("status") ON TABLE "public"."showings" FROM "mde_business_writer";

GRANT INSERT ("status"), SELECT ("status") ON TABLE "public"."showings" TO "mde_business_writer";
