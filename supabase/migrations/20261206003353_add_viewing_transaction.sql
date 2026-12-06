SET local check_function_bodies = off;
SET local lock_timeout = '5s';
SET local statement_timeout = '60s';

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

DROP POLICY IF EXISTS "leads_business_self" ON "public"."leads";

DROP POLICY IF EXISTS "partners_business_self" ON "public"."partners";

CREATE TABLE "mde_private"."actor_token_keys" (
  "id"         text                     NOT NULL DEFAULT 'primary'::text,
  "secret"     text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "actor_token_keys_pkey" PRIMARY KEY (id),
  CONSTRAINT "actor_token_keys_secret_check" CHECK (((length(secret) >= 32) AND (length(secret) <= 256))),
  CONSTRAINT "actor_token_keys_primary" CHECK ((id = 'primary'::text))
);

ALTER TABLE "mde_private"."actor_token_keys"
  ENABLE ROW LEVEL SECURITY;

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
  p_actor_token text,
  p_limit       integer                  DEFAULT 20,
  p_before_at   timestamp with time zone DEFAULT NULL::timestamp WITH time zone,
  p_before_id   uuid                     DEFAULT NULL::uuid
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
  v_hash := encode(pg_catalog.sha256(convert_to(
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

  -- A single definer lookup returns the landlord and broker without granting
  -- the writer broad read policies on apartments or landlord_profiles.
  select r.landlord_id, r.agent_id into v_landlord, v_agent
  from mde_private.resolve_listing_broker(p_apartment_id) r;

  if v_landlord is null then
    raise exception 'Apartment not found' using errcode = 'P0002';
  end if;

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

CREATE OR REPLACE FUNCTION mde_private.resolve_listing_broker (
  p_apartment_id uuid
)
  RETURNS TABLE (
    landlord_id uuid,
    agent_id    uuid
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select a.landlord_id, lp.user_id
  from public.apartments a
  join public.landlord_profiles lp on lp.id = a.landlord_id
  where a.id = p_apartment_id;
$function$;

CREATE OR REPLACE FUNCTION mde_private.verify_actor_token (
  p_token text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_payload text;
  v_signature text;
  v_secret text;
  v_expected bytea;
  v_given bytea;
  v_json jsonb;
  v_sub uuid;
  v_iat numeric;
  v_exp numeric;
  v_diff integer := 0;
  v_i integer;
begin
  -- Bound the input before splitting or decoding it.
  if p_token is null or p_token = '' or length(p_token) > 4096 then
    return null;
  end if;
  if array_length(string_to_array(p_token, '.'), 1) <> 2 then
    return null;
  end if;

  -- Hex avoids base64 padding and line wrapping. The signed string is the hex
  -- payload segment, exactly as sent.
  v_payload := lower(regexp_replace(split_part(p_token, '.', 1), '\s', '', 'g'));
  v_signature := lower(regexp_replace(split_part(p_token, '.', 2), '\s', '', 'g'));

  if v_payload !~ '^[0-9a-f]+$'
     or v_signature !~ '^[0-9a-f]+$'
     or length(v_payload) % 2 <> 0
     or length(v_signature) <> 64 then
    return null;
  end if;

  select k.secret into v_secret
  from mde_private.actor_token_keys k
  limit 1;
  if v_secret is null then
    -- A missing key is an operational fault, not a forged token.
    raise exception 'Actor token key not configured' using errcode = 'MDE06';
  end if;

  v_expected := extensions.hmac(
    convert_to(v_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256');

  begin
    v_given := decode(v_signature, 'hex');
  exception when others then
    return null;
  end;

  -- A SHA-256 HMAC is exactly 32 bytes. Reject truncation and extension before
  -- comparing, then fold all 32 bytes without early exit.
  if length(v_expected) <> 32 or length(v_given) <> 32 then
    return null;
  end if;
  for v_i in 0..31 loop
    v_diff := v_diff | (get_byte(v_expected, v_i) # get_byte(v_given, v_i));
  end loop;
  if v_diff <> 0 then
    return null;
  end if;

  begin
    v_json := convert_from(decode(v_payload, 'hex'), 'UTF8')::jsonb;
  exception when others then
    return null;
  end;

  if v_json->>'aud' is distinct from 'mde-mastra'
     or v_json->>'iss' is distinct from 'mde-profile' then
    return null;
  end if;

  begin
    v_iat := (v_json->>'iat')::numeric;
    v_exp := (v_json->>'exp')::numeric;
  exception when others then
    return null;
  end;

  -- Use the actual statement time, not the transaction snapshot. Every token
  -- must state its issue time, live no longer than 60 seconds and be unexpired.
  if v_iat is null or v_exp is null
     or v_iat > extract(epoch from clock_timestamp()) + 5
     or v_exp <= v_iat
     or v_exp - v_iat > 60
     or v_exp < extract(epoch from clock_timestamp()) then
    return null;
  end if;

  begin
    v_sub := (v_json->>'sub')::uuid;
  exception when others then
    return null;
  end;
  return v_sub;
end;
$function$;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_assigned_member_fkey" FOREIGN KEY (assigned_partner_id, assigned_member_profile_id) REFERENCES public.partner_members(partner_id, profile_id)
    ON DELETE RESTRICT NOT VALID;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_assigned_member_pair" CHECK (((assigned_partner_id IS NULL) = (assigned_member_profile_id IS NULL))) NOT VALID;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_assigned_partner_landlord_fkey" FOREIGN KEY (assigned_partner_id, landlord_id) REFERENCES public.partners(id, landlord_profile_id) ON DELETE RESTRICT NOT VALID;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_assigned_partner_matches_lead" CHECK (((assigned_partner_id IS NULL) OR (assigned_partner_id = partner_id))) NOT VALID;

ALTER TABLE "public"."leads" VALIDATE CONSTRAINT "leads_assigned_member_fkey";
ALTER TABLE "public"."leads" VALIDATE CONSTRAINT "leads_assigned_member_pair";
ALTER TABLE "public"."leads" VALIDATE CONSTRAINT "leads_assigned_partner_landlord_fkey";
ALTER TABLE "public"."leads" VALIDATE CONSTRAINT "leads_assigned_partner_matches_lead";

ALTER TABLE "public"."partner_members"
  ADD CONSTRAINT "partner_members_revoked_check" CHECK (((revoked_at IS NULL) OR (revoked_at >= created_at)));

CREATE POLICY "actor_token_keys_verifier" ON "mde_private"."actor_token_keys"
  FOR SELECT
  TO "mde_token_verifier"
  USING (true);

CREATE POLICY "apartments_listing_resolver" ON "public"."apartments"
  FOR SELECT
  TO "mde_listing_resolver"
  USING (true);

CREATE POLICY "landlord_profiles_listing_resolver" ON "public"."landlord_profiles"
  FOR SELECT
  TO "mde_listing_resolver"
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

CREATE POLICY "partners_business_self" ON "public"."partners"
  FOR SELECT
  TO "mde_business_reader"
  USING (((profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) OR (EXISTS ( SELECT 1
   FROM public.partner_members m
  WHERE ((m.partner_id = partners.id) AND (m.profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND (m.revoked_at IS NULL))))));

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

CREATE POLICY "user_roles_writer_live_broker" ON "public"."user_roles"
  FOR SELECT
  TO "mde_business_writer"
  USING (((ROLE = ANY (ARRAY['broker'::text, 'owner'::text])) AND (revoked_at IS NULL) AND ((expires_at IS NULL) OR (expires_at > now()))));

COMMENT ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) IS 'Returns the landlord and assigned broker user for one apartment. SECURITY DEFINER so the writer needs no broad apartments/landlord_profiles lookup policy.';

COMMENT ON FUNCTION "mde_private"."verify_actor_token"(text) IS 'Verifies an MDE actor token (HMAC-SHA256 over a hex payload; aud=mde-mastra; iss=mde-profile; iat/exp with at most 60 seconds TTL; unexpired) and returns the profile id. Runs as the non-login mde_token_verifier. MDE06 means the key is not configured. Not granted to any login.';

COMMENT ON TABLE "mde_private"."actor_token_keys" IS 'Server-held HMAC key read only by mde_token_verifier; no writer or runtime login access.';

REVOKE ALL ON FUNCTION "mde_private"."business_actor_id"() FROM "mde_business_writer";

GRANT EXECUTE ON FUNCTION "mde_private"."business_actor_id"() TO "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."get_rental_details"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."get_rental_details"(uuid) TO "mde_rental_reader";

REVOKE ALL ON FUNCTION "mde_private"."get_rental_details"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."get_rental_details"(uuid) TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp WITH time zone, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp WITH time zone, uuid) TO "mde_business_login";

REVOKE ALL ON FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp WITH time zone, uuid) FROM "mde_business_writer";

GRANT EXECUTE ON FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp WITH time zone, uuid) TO "mde_business_writer";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_writer";
GRANT CREATE ON SCHEMA "mde_private" TO "mde_business_writer";
ALTER FUNCTION "mde_private"."list_my_viewings"(text, integer, timestamp WITH time zone, uuid) OWNER TO "mde_business_writer";
REVOKE CREATE ON SCHEMA "mde_private" FROM "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp WITH time zone, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp WITH time zone, text, text) TO "mde_business_login";

REVOKE ALL ON FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp WITH time zone, text, text) FROM "mde_business_writer";

GRANT EXECUTE ON FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp WITH time zone, text, text) TO "mde_business_writer";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_writer";
GRANT CREATE ON SCHEMA "mde_private" TO "mde_business_writer";
ALTER FUNCTION "mde_private"."request_viewing"(text, uuid, timestamp WITH time zone, text, text) OWNER TO "mde_business_writer";
REVOKE CREATE ON SCHEMA "mde_private" FROM "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) TO "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) TO "postgres";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_listing_resolver";
GRANT CREATE ON SCHEMA "mde_private" TO "mde_listing_resolver";
ALTER FUNCTION "mde_private"."resolve_listing_broker"(uuid) OWNER TO "mde_listing_resolver";
REVOKE CREATE ON SCHEMA "mde_private" FROM "mde_listing_resolver";


REVOKE ALL ON FUNCTION "mde_private"."verify_actor_token"(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."verify_actor_token"(text) TO "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."verify_actor_token"(text) FROM "mde_token_verifier";

GRANT EXECUTE ON FUNCTION "mde_private"."verify_actor_token"(text) TO "mde_token_verifier";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_token_verifier";
GRANT USAGE ON SCHEMA "extensions" TO "mde_token_verifier";
GRANT CREATE ON SCHEMA "mde_private" TO "mde_token_verifier";
ALTER FUNCTION "mde_private"."verify_actor_token"(text) OWNER TO "mde_token_verifier";
REVOKE CREATE ON SCHEMA "mde_private" FROM "mde_token_verifier";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_business_login";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_login";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_business_writer";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_writer";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_token_verifier";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_token_verifier";

GRANT SELECT ("secret") ON TABLE "mde_private"."actor_token_keys" TO "mde_token_verifier";

GRANT SELECT ("id", "landlord_id") ON TABLE "public"."apartments" TO "mde_listing_resolver";

GRANT SELECT ("id", "user_id") ON TABLE "public"."landlord_profiles" TO "mde_listing_resolver";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_listing_resolver";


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

REVOKE ALL ("assigned_member_profile_id") ON TABLE "public"."leads" FROM "mde_business_reader";

GRANT SELECT ("assigned_member_profile_id") ON TABLE "public"."leads" TO "mde_business_reader";

REVOKE ALL ("assigned_partner_id") ON TABLE "public"."leads" FROM "mde_business_reader";

GRANT SELECT ("assigned_partner_id") ON TABLE "public"."leads" TO "mde_business_reader";

REVOKE ALL ("apartment_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("apartment_id"), SELECT ("apartment_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("assigned_agent_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("assigned_agent_id"), SELECT ("assigned_agent_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("assigned_member_profile_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("assigned_member_profile_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("assigned_partner_id") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT INSERT ("assigned_partner_id") ON TABLE "public"."leads" TO "mde_business_writer";

REVOKE ALL ("created_at") ON TABLE "public"."leads" FROM "mde_business_writer";

GRANT SELECT ("created_at") ON TABLE "public"."leads" TO "mde_business_writer";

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

REVOKE ALL ("expires_at") ON TABLE "public"."user_roles" FROM "mde_business_writer";

GRANT SELECT ("expires_at") ON TABLE "public"."user_roles" TO "mde_business_writer";

REVOKE ALL ("revoked_at") ON TABLE "public"."user_roles" FROM "mde_business_writer";

GRANT SELECT ("revoked_at") ON TABLE "public"."user_roles" TO "mde_business_writer";

REVOKE ALL ("role") ON TABLE "public"."user_roles" FROM "mde_business_writer";

GRANT SELECT ("role") ON TABLE "public"."user_roles" TO "mde_business_writer";

REVOKE ALL ("user_id") ON TABLE "public"."user_roles" FROM "mde_business_writer";

GRANT SELECT ("user_id") ON TABLE "public"."user_roles" TO "mde_business_writer";
