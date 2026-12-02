-- CLI 3.2.0 pg-delta owner-ordering workaround: transfer the restricted
-- function owner after its ACL changes and before revoking temporary CREATE.
SET local check_function_bodies = off;

CREATE TABLE "mde_private"."profile_issuers" (
  "runtime_login" name NOT NULL,
  "issuer"        text NOT NULL,
  CONSTRAINT "profile_issuers_issuer_check" CHECK (((length(issuer) >= 1) AND (length(issuer) <= 256))),
  CONSTRAINT "profile_issuers_pkey" PRIMARY KEY (runtime_login)
);

ALTER TABLE "mde_private"."profile_issuers"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "mde_private"."profile_provision_audit" (
  "id"            uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "profile_id"    uuid                     NOT NULL,
  "runtime_login" name                     NOT NULL DEFAULT SESSION_USER,
  "occurred_at"   timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT "profile_provision_audit_pkey" PRIMARY KEY (id)
);

ALTER TABLE "mde_private"."profile_provision_audit"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "mde_private"."user_role_events" (
  "id"             bigint                   GENERATED ALWAYS AS IDENTITY NOT NULL,
  "user_role_id"   uuid                     NOT NULL,
  "actor_id"       uuid,
  "maintenance"    boolean                  NOT NULL DEFAULT false,
  "runtime_login"  name                     NOT NULL DEFAULT SESSION_USER,
  "action"         text                     NOT NULL,
  "previous_state" jsonb,
  "new_state"      jsonb                    NOT NULL,
  "occurred_at"    timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT "user_role_events_action_check" CHECK ((action = ANY (ARRAY['grant'::text, 'revoke'::text, 'restore'::text, 'change'::text]))),
  CONSTRAINT "user_role_events_check" CHECK ((maintenance = (actor_id IS NULL))),
  CONSTRAINT "user_role_events_pkey" PRIMARY KEY (id)
);

ALTER TABLE "mde_private"."user_role_events"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."apartments" (
  "id"                uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "title"             text                     NOT NULL,
  "description"       text,
  "neighborhood_id"   uuid                     NOT NULL,
  "landlord_id"       uuid                     NOT NULL,
  "created_by"        uuid,
  "bedrooms"          integer,
  "bathrooms"         numeric(4,1),
  "size_sqm"          numeric(10,2),
  "furnished"         boolean,
  "price_monthly"     numeric(12,2),
  "currency"          text,
  "amenities"         text[],
  "pet_friendly"      boolean,
  "latitude"          numeric(10,7),
  "longitude"         numeric(10,7),
  "source_key"        text,
  "source_listing_id" text,
  "source_url"        text,
  "created_at"        timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"        timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "apartments_bathrooms_check" CHECK (((bathrooms >= (0)::numeric) AND (bathrooms < 'Infinity'::numeric))),
  CONSTRAINT "apartments_bedrooms_check" CHECK ((bedrooms >= 0)),
  CONSTRAINT "apartments_check1" CHECK (((latitude IS NULL) = (longitude IS NULL))),
  CONSTRAINT "apartments_check2" CHECK (((source_listing_id IS NULL) OR (source_key IS NOT NULL))),
  CONSTRAINT "apartments_check" CHECK (((price_monthly IS NULL) OR (currency IS NOT NULL))),
  CONSTRAINT "apartments_currency_check" CHECK ((currency ~ '^[A-Z]{3}$'::text)),
  CONSTRAINT "apartments_id_landlord_unique" UNIQUE (id, landlord_id),
  CONSTRAINT "apartments_latitude_check" CHECK (((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric))),
  CONSTRAINT "apartments_longitude_check" CHECK (((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric))),
  CONSTRAINT "apartments_pkey" PRIMARY KEY (id),
  CONSTRAINT "apartments_price_monthly_check" CHECK (((price_monthly >= (0)::numeric) AND (price_monthly < 'Infinity'::numeric))),
  CONSTRAINT "apartments_size_sqm_check" CHECK (((size_sqm > (0)::numeric) AND (size_sqm < 'Infinity'::numeric))),
  CONSTRAINT "apartments_source_key_source_listing_id_key" UNIQUE (source_key, source_listing_id),
  CONSTRAINT "apartments_source_listing_id_check" CHECK (((source_listing_id IS NULL) OR (btrim(source_listing_id) <> ''::text))),
  CONSTRAINT "apartments_source_url_check" CHECK (((source_url IS NULL) OR (source_url ~ '^https://[^[:space:]]+$'::text))),
  CONSTRAINT "apartments_source_url_key" UNIQUE (source_url),
  CONSTRAINT "apartments_title_check" CHECK ((btrim(title) <> ''::text)),
  CONSTRAINT "apartments_updated_at_check" CHECK (isfinite(updated_at))
);

ALTER TABLE "public"."apartments"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."apartments" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."idempotency_keys" (
  "actor_id"     uuid                     NOT NULL,
  "operation"    text                     NOT NULL,
  "key"          text                     NOT NULL,
  "request_hash" text                     NOT NULL,
  "response"     jsonb,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "completed_at" timestamp with time zone,
  CONSTRAINT "idempotency_keys_check1" CHECK (((completed_at IS NULL) OR (completed_at >= created_at))),
  CONSTRAINT "idempotency_keys_check" CHECK (((response IS NULL) = (completed_at IS NULL))),
  CONSTRAINT "idempotency_keys_key_check" CHECK (((length(key) >= 1) AND (length(key) <= 200) AND (btrim(key) <> ''::text))),
  CONSTRAINT "idempotency_keys_operation_check" CHECK (((length(operation) >= 1) AND (length(operation) <= 100) AND (btrim(operation) <> ''::text))),
  CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY (actor_id, operation, key),
  CONSTRAINT "idempotency_keys_request_hash_check" CHECK ((request_hash ~ '^[0-9a-f]{64}$'::text)),
  CONSTRAINT "idempotency_keys_response_check" CHECK (((response IS NULL) OR (jsonb_typeof(response) = 'object'::text)))
);

ALTER TABLE "public"."idempotency_keys"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."idempotency_keys" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."landlord_profiles" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"      uuid                     NOT NULL,
  "kind"         text                     NOT NULL,
  "display_name" text                     NOT NULL,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "landlord_profiles_display_name_check" CHECK ((btrim(display_name) <> ''::text)),
  CONSTRAINT "landlord_profiles_id_user_unique" UNIQUE (id, user_id),
  CONSTRAINT "landlord_profiles_kind_check" CHECK ((btrim(kind) <> ''::text)),
  CONSTRAINT "landlord_profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "landlord_profiles_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "landlord_profiles_user_id_key" UNIQUE (user_id)
);

ALTER TABLE "public"."landlord_profiles"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."landlord_profiles" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."leads" (
  "id"                uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"           uuid                     NOT NULL,
  "apartment_id"      uuid                     NOT NULL,
  "landlord_id"       uuid                     NOT NULL,
  "assigned_agent_id" uuid                     NOT NULL,
  "partner_id"        uuid,
  "source"            text                     NOT NULL DEFAULT 'ask_mde'::text,
  "status"            text                     NOT NULL DEFAULT 'new'::text,
  "request_operation" text                     NOT NULL DEFAULT 'request_viewing'::text,
  "idempotency_key"   text                     NOT NULL,
  "created_at"        timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"        timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "leads_id_apartment_id_key" UNIQUE (id, apartment_id),
  CONSTRAINT "leads_pkey" PRIMARY KEY (id),
  CONSTRAINT "leads_request_operation_check" CHECK ((request_operation = 'request_viewing'::text)),
  CONSTRAINT "leads_source_check" CHECK ((btrim(source) <> ''::text)),
  CONSTRAINT "leads_status_check" CHECK ((status = ANY (ARRAY['new'::text, 'contacted'::text, 'qualified'::text, 'converted'::text, 'closed'::text, 'cancelled'::text]))),
  CONSTRAINT "leads_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "leads_user_id_request_operation_idempotency_key_key" UNIQUE (user_id, request_operation, idempotency_key)
);

ALTER TABLE "public"."leads"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."leads" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."neighborhoods" (
  "id"                uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "slug"              text                     NOT NULL,
  "name"              text                     NOT NULL,
  "city"              text                     NOT NULL DEFAULT 'Medellín'::text,
  "safety_score"      numeric(4,1),
  "walkability_score" numeric(4,1),
  "nomad_score"       numeric(4,1),
  "metadata"          jsonb                    NOT NULL DEFAULT '{}'::jsonb,
  "created_at"        timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"        timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "neighborhoods_city_check" CHECK ((btrim(city) <> ''::text)),
  CONSTRAINT "neighborhoods_metadata_check" CHECK ((jsonb_typeof(metadata) = 'object'::text)),
  CONSTRAINT "neighborhoods_name_check" CHECK ((btrim(name) <> ''::text)),
  CONSTRAINT "neighborhoods_pkey" PRIMARY KEY (id),
  CONSTRAINT "neighborhoods_scores_range"
    CHECK
    ((((safety_score IS NULL) OR ((safety_score >= (0)::numeric) AND (safety_score <= (10)::numeric))) AND ((walkability_score IS NULL) OR ((walkability_score >= (0)::numeric) AND
    (walkability_score <= (10)::numeric))) AND ((nomad_score IS NULL) OR ((nomad_score >= (0)::numeric) AND (nomad_score <= (10)::numeric))))),
  CONSTRAINT "neighborhoods_slug_check" CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
  CONSTRAINT "neighborhoods_slug_key" UNIQUE (slug),
  CONSTRAINT "neighborhoods_updated_at_check" CHECK (isfinite(updated_at))
);

ALTER TABLE "public"."neighborhoods"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."neighborhoods" FROM "service_role";

CREATE TABLE "public"."partner_members" (
  "partner_id" uuid                     NOT NULL,
  "profile_id" uuid                     NOT NULL,
  "role"       text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "partner_members_pkey" PRIMARY KEY (partner_id, profile_id),
  CONSTRAINT "partner_members_role_check" CHECK ((role = ANY (ARRAY['owner'::text, 'manager'::text, 'agent'::text, 'member'::text]))),
  CONSTRAINT "partner_members_updated_at_check" CHECK (isfinite(updated_at))
);

ALTER TABLE "public"."partner_members"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."partner_members" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."partners" (
  "id"                  uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "profile_id"          uuid                     NOT NULL,
  "landlord_profile_id" uuid,
  "type"                text                     NOT NULL,
  "display_name"        text                     NOT NULL,
  "created_at"          timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"          timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "partners_display_name_check" CHECK ((btrim(display_name) <> ''::text)),
  CONSTRAINT "partners_id_landlord_profile_id_key" UNIQUE (id, landlord_profile_id),
  CONSTRAINT "partners_landlord_profile_id_key" UNIQUE (landlord_profile_id),
  CONSTRAINT "partners_pkey" PRIMARY KEY (id),
  CONSTRAINT "partners_type_check"
    CHECK ((type = ANY (ARRAY['host'::text, 'venue'::text, 'broker'::text, 'sponsor'::text, 'agency'::text, 'vendor'::text, 'tour'::text, 'creator'::text, 'developer'::text]))),
  CONSTRAINT "partners_updated_at_check" CHECK (isfinite(updated_at))
);

ALTER TABLE "public"."partners"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."partners" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."profiles" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "identity_issuer"  text                     NOT NULL,
  "identity_subject" text                     NOT NULL,
  "email"            text                     NOT NULL,
  "full_name"        text,
  "created_at"       timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"       timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "profiles_email_check" CHECK (((length(email) >= 1) AND (length(email) <= 320))),
  CONSTRAINT "profiles_full_name_check" CHECK ((length(full_name) <= 100)),
  CONSTRAINT "profiles_identity_issuer_check" CHECK (((length(identity_issuer) >= 1) AND (length(identity_issuer) <= 256))),
  CONSTRAINT "profiles_identity_issuer_identity_subject_key" UNIQUE (identity_issuer, identity_subject),
  CONSTRAINT "profiles_identity_subject_check" CHECK (((length(identity_subject) >= 1) AND (length(identity_subject) <= 512))),
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."profiles"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."profiles" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."rental_listing_images" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "listing_id"   uuid                     NOT NULL,
  "storage_path" text                     NOT NULL,
  "source_url"   text,
  "sort_order"   integer                  NOT NULL DEFAULT 0,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "rental_listing_images_listing_id_storage_path_key" UNIQUE (listing_id, storage_path),
  CONSTRAINT "rental_listing_images_pkey" PRIMARY KEY (id),
  CONSTRAINT "rental_listing_images_sort_order_check" CHECK ((sort_order >= 0)),
  CONSTRAINT "rental_listing_images_source_url_check" CHECK (((source_url IS NULL) OR (source_url ~ '^https://[^[:space:]]+$'::text))),
  CONSTRAINT "rental_listing_images_storage_path_check" CHECK ((btrim(storage_path) <> ''::text))
);

ALTER TABLE "public"."rental_listing_images"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."rental_listing_images" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."rental_listing_sources" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "source_key" text                     NOT NULL,
  "base_url"   text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "rental_listing_sources_base_url_check" CHECK (((base_url IS NULL) OR (base_url ~ '^https://[^[:space:]]+$'::text))),
  CONSTRAINT "rental_listing_sources_pkey" PRIMARY KEY (id),
  CONSTRAINT "rental_listing_sources_source_key_check" CHECK ((source_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)),
  CONSTRAINT "rental_listing_sources_source_key_key" UNIQUE (source_key)
);

ALTER TABLE "public"."rental_listing_sources"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."rental_listing_sources" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."showings" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "lead_id"      uuid                     NOT NULL,
  "apartment_id" uuid                     NOT NULL,
  "scheduled_at" timestamp with time zone NOT NULL,
  "status"       text                     NOT NULL DEFAULT 'requested'::text,
  "renter_notes" text,
  "host_notes"   text,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "showings_lead_id_key" UNIQUE (lead_id),
  CONSTRAINT "showings_pkey" PRIMARY KEY (id),
  CONSTRAINT "showings_scheduled_at_check" CHECK (isfinite(scheduled_at)),
  CONSTRAINT "showings_status_check" CHECK ((status = ANY (ARRAY['requested'::text, 'confirmed'::text, 'completed'::text, 'cancelled'::text]))),
  CONSTRAINT "showings_updated_at_check" CHECK (isfinite(updated_at))
);

ALTER TABLE "public"."showings"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."showings" FROM "anon", "authenticated", "service_role";

CREATE TABLE "public"."user_roles" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"    uuid                     NOT NULL,
  "role"       text                     NOT NULL,
  "granted_by" uuid,
  "granted_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "user_roles_check1" CHECK (((revoked_at IS NULL) OR (revoked_at >= granted_at))),
  CONSTRAINT "user_roles_check" CHECK (((expires_at IS NULL) OR (expires_at > granted_at))),
  CONSTRAINT "user_roles_pkey" PRIMARY KEY (id),
  CONSTRAINT "user_roles_role_check"
    CHECK ((role = ANY (ARRAY['user'::text, 'moderator'::text, 'admin'::text, 'super_admin'::text, 'broker'::text, 'owner'::text, 'organizer'::text]))),
  CONSTRAINT "user_roles_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "user_roles_user_id_role_key" UNIQUE (user_id, ROLE)
);

ALTER TABLE "public"."user_roles"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."user_roles" FROM "anon", "authenticated", "service_role";

CREATE OR REPLACE FUNCTION mde_private.audit_user_role()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  event_action text;
  operator_id uuid := nullif(current_setting('mde.role_actor_id',true),'')::uuid;
  maintenance_mode boolean := coalesce(current_setting('mde.role_maintenance',true) = 'on',false);
begin
  if (operator_id is null and not (session_user = 'postgres' and maintenance_mode))
     or (operator_id is not null and maintenance_mode) then
    raise exception 'Verified role change actor required' using errcode='42501';
  end if;
  if tg_op = 'INSERT' then
    insert into mde_private.user_role_events(user_role_id,actor_id,maintenance,action,new_state)
    values (new.id,operator_id,maintenance_mode,'grant',to_jsonb(new));
    return new;
  end if;
  if new.id is distinct from old.id or new.user_id is distinct from old.user_id
    or new.role is distinct from old.role then
    raise exception 'Role identity cannot change' using errcode = '22023';
  end if;
  if (new.granted_by,new.granted_at,new.expires_at,new.revoked_at)
    is not distinct from (old.granted_by,old.granted_at,old.expires_at,old.revoked_at) then
    return new;
  end if;
  event_action := case when old.revoked_at is null and new.revoked_at is not null then 'revoke'
    when old.revoked_at is not null and new.revoked_at is null then 'restore'
    else 'change' end;
  insert into mde_private.user_role_events(user_role_id,actor_id,maintenance,action,previous_state,new_state)
  values (new.id,operator_id,maintenance_mode,event_action,to_jsonb(old),to_jsonb(new));
  return new;
end $function$;

CREATE OR REPLACE FUNCTION mde_private.business_actor_id()
  RETURNS uuid
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select nullif(current_setting('mde.business_actor_id',true),'')::uuid
$function$;

CREATE OR REPLACE FUNCTION mde_private.ensure_profile (
  p_issuer  text,
  p_subject text,
  p_email   text,
  p_name    text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare v_profile_id uuid;
begin
  if not exists (
    select 1 from mde_private.profile_issuers
    where runtime_login = session_user and issuer = p_issuer
  ) then
    raise exception 'Profile issuer not authorized' using errcode = '42501';
  end if;
  if p_subject is null or length(p_subject) not between 1 and 512
     or btrim(p_subject) = ''
     or p_email is null or length(p_email) not between 1 and 320
     or btrim(p_email) = ''
     or length(p_name) > 100 then
    raise exception 'Invalid profile input' using errcode = '22023';
  end if;
  perform pg_catalog.set_config('mde.actor_issuer', p_issuer, true);
  perform pg_catalog.set_config('mde.actor_subject', p_subject, true);
  insert into public.profiles (identity_issuer, identity_subject, email, full_name)
  values (p_issuer, p_subject, p_email, p_name)
  on conflict (identity_issuer, identity_subject) do update
    set updated_at = greatest(profiles.updated_at, pg_catalog.clock_timestamp())
  returning id into v_profile_id;
  insert into mde_private.profile_provision_audit (profile_id) values (v_profile_id);
  return v_profile_id;
end;
$function$;


CREATE OR REPLACE FUNCTION mde_private.prevent_role_history_removal()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  raise exception 'Role history is append-only; revoke instead of deleting a role' using errcode = '42501';
end $function$;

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
    image_paths   text[]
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
$function$;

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

REVOKE ALL ON FUNCTION "public"."mde_neighborhood_updated_at"() FROM PUBLIC, "anon", "authenticated", "service_role";

ALTER TABLE "public"."apartments"
  ADD CONSTRAINT "apartments_landlord_id_fkey" FOREIGN KEY (landlord_id) REFERENCES public.landlord_profiles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_apartment_id_landlord_id_fkey" FOREIGN KEY (apartment_id, landlord_id) REFERENCES public.apartments(id, landlord_id) ON DELETE RESTRICT;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_landlord_id_assigned_agent_id_fkey" FOREIGN KEY (landlord_id, assigned_agent_id) REFERENCES public.landlord_profiles(id, user_id) ON DELETE RESTRICT;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_user_id_request_operation_idempotency_key_fkey" FOREIGN KEY (user_id, request_operation, idempotency_key)
    REFERENCES public.idempotency_keys(actor_id, operation, key) ON DELETE RESTRICT;

ALTER TABLE "public"."apartments"
  ADD CONSTRAINT "apartments_neighborhood_id_fkey" FOREIGN KEY (neighborhood_id) REFERENCES public.neighborhoods(id) ON DELETE RESTRICT;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_partner_id_landlord_id_fkey" FOREIGN KEY (partner_id, landlord_id) REFERENCES public.partners(id, landlord_profile_id) ON DELETE RESTRICT;

ALTER TABLE "public"."partners"
  ADD CONSTRAINT "partners_landlord_profile_id_profile_id_fkey" FOREIGN KEY (landlord_profile_id, profile_id) REFERENCES public.landlord_profiles(id, user_id) ON DELETE RESTRICT;

ALTER TABLE "public"."partner_members"
  ADD CONSTRAINT "partner_members_partner_id_fkey" FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE RESTRICT;

ALTER TABLE "mde_private"."profile_provision_audit"
  ADD CONSTRAINT "profile_provision_audit_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES public.profiles(id);

ALTER TABLE "mde_private"."user_role_events"
  ADD CONSTRAINT "user_role_events_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."apartments"
  ADD CONSTRAINT "apartments_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."idempotency_keys"
  ADD CONSTRAINT "idempotency_keys_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."landlord_profiles"
  ADD CONSTRAINT "landlord_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."leads"
  ADD CONSTRAINT "leads_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."partner_members"
  ADD CONSTRAINT "partner_members_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."partners"
  ADD CONSTRAINT "partners_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."rental_listing_images"
  ADD CONSTRAINT "rental_listing_images_listing_id_fkey" FOREIGN KEY (listing_id) REFERENCES public.apartments(id) ON DELETE CASCADE;

ALTER TABLE "public"."apartments"
  ADD CONSTRAINT "apartments_source_key_fkey" FOREIGN KEY (source_key) REFERENCES public.rental_listing_sources(source_key) ON DELETE RESTRICT;

ALTER TABLE "public"."showings"
  ADD CONSTRAINT "showings_lead_id_apartment_id_fkey" FOREIGN KEY (lead_id, apartment_id) REFERENCES public.leads(id, apartment_id) ON DELETE RESTRICT;

ALTER TABLE "public"."user_roles"
  ADD CONSTRAINT "user_roles_granted_by_fkey" FOREIGN KEY (granted_by) REFERENCES public.profiles(id) ON DELETE RESTRICT;

ALTER TABLE "mde_private"."user_role_events"
  ADD CONSTRAINT "user_role_events_user_role_id_fkey" FOREIGN KEY (user_role_id) REFERENCES public.user_roles(id) ON DELETE RESTRICT;

ALTER TABLE "public"."user_roles"
  ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT;

CREATE INDEX user_role_events_actor ON mde_private.user_role_events USING btree (actor_id);

CREATE INDEX user_role_events_role ON mde_private.user_role_events USING btree (user_role_id, id);

CREATE INDEX apartments_landlord ON public.apartments USING btree (landlord_id);

CREATE INDEX apartments_search_budget ON public.apartments USING btree (neighborhood_id, currency, price_monthly, id);

CREATE INDEX idx_neighborhoods_city ON public.neighborhoods USING btree (city);

CREATE INDEX idx_neighborhoods_name ON public.neighborhoods USING btree (name);

CREATE INDEX leads_apartment ON public.leads USING btree (apartment_id, landlord_id);

CREATE INDEX leads_broker ON public.leads USING btree (assigned_agent_id, created_at DESC);

CREATE INDEX leads_customer ON public.leads USING btree (user_id, created_at DESC);

CREATE INDEX leads_landlord ON public.leads USING btree (landlord_id, assigned_agent_id);

CREATE INDEX leads_partner ON public.leads USING btree (partner_id, landlord_id);

CREATE INDEX partner_members_profile ON public.partner_members USING btree (profile_id, partner_id);

CREATE INDEX partners_profile ON public.partners USING btree (profile_id);

CREATE INDEX rental_listing_images_order ON public.rental_listing_images USING btree (listing_id, sort_order, id);

CREATE INDEX showings_apartment_time ON public.showings USING btree (apartment_id, scheduled_at);

CREATE INDEX user_roles_granted_by ON public.user_roles USING btree (granted_by);

CREATE TRIGGER user_role_events_immutable
  BEFORE DELETE OR UPDATE ON mde_private.user_role_events
  FOR EACH ROW
  EXECUTE FUNCTION mde_private.prevent_role_history_removal();

CREATE TRIGGER user_role_events_no_truncate
  BEFORE TRUNCATE ON mde_private.user_role_events
  FOR EACH STATEMENT
  EXECUTE FUNCTION mde_private.prevent_role_history_removal();

CREATE TRIGGER apartments_updated_at
  BEFORE UPDATE ON public.apartments
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE TRIGGER landlord_profiles_updated_at
  BEFORE UPDATE ON public.landlord_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE TRIGGER leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE TRIGGER neighborhoods_updated_at
  BEFORE UPDATE ON public.neighborhoods
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE TRIGGER partner_members_updated_at
  BEFORE UPDATE ON public.partner_members
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE TRIGGER partners_updated_at
  BEFORE UPDATE ON public.partners
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE TRIGGER showings_updated_at
  BEFORE UPDATE ON public.showings
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE TRIGGER user_roles_audit
  AFTER INSERT OR UPDATE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION mde_private.audit_user_role();

CREATE TRIGGER user_roles_no_delete
  BEFORE DELETE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION mde_private.prevent_role_history_removal();

CREATE TRIGGER user_roles_no_truncate
  BEFORE TRUNCATE ON public.user_roles
  FOR EACH STATEMENT
  EXECUTE FUNCTION mde_private.prevent_role_history_removal();

CREATE TRIGGER user_roles_updated_at
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE POLICY "profile_issuer_lookup" ON "mde_private"."profile_issuers"
  FOR SELECT
  TO "mde_profile_writer"
  USING ((runtime_login = SESSION_USER));

CREATE POLICY "profile_audit_insert" ON "mde_private"."profile_provision_audit"
  FOR INSERT
  TO "mde_profile_writer"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE (p.id = profile_provision_audit.profile_id))));

CREATE POLICY "apartments_rental_reader" ON "public"."apartments"
  FOR SELECT
  TO "mde_rental_reader"
  USING (true);

CREATE POLICY "idempotency_business_self" ON "public"."idempotency_keys"
  FOR SELECT
  TO "mde_business_reader"
  USING ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "leads_business_self" ON "public"."leads"
  FOR SELECT
  TO "mde_business_reader"
  USING
    (((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) OR ((assigned_agent_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND
    (EXISTS ( SELECT 1
   FROM public.user_roles r
  WHERE
    ((r.user_id = leads.assigned_agent_id) AND (r.role = ANY (ARRAY['broker'::text, 'owner'::text])) AND (r.revoked_at IS NULL) AND ((r.expires_at IS NULL) OR (r.expires_at >
    now()))))))));

CREATE POLICY "neighborhoods_discovery" ON "public"."neighborhoods"
  FOR SELECT
  TO "anon", "authenticated"
  USING (true);

CREATE POLICY "neighborhoods_rental_reader" ON "public"."neighborhoods"
  FOR SELECT
  TO "mde_rental_reader"
  USING (true);

CREATE POLICY "partner_members_business_self" ON "public"."partner_members"
  FOR SELECT
  TO "mde_business_reader"
  USING ((profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "partners_business_self" ON "public"."partners"
  FOR SELECT
  TO "mde_business_reader"
  USING (((profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) OR (EXISTS ( SELECT 1
   FROM public.partner_members m
  WHERE ((m.partner_id = partners.id) AND (m.profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)))))));

CREATE POLICY "profile_writer_insert" ON "public"."profiles"
  FOR INSERT
  TO "mde_profile_writer"
  WITH
    CHECK
    (((identity_issuer = ( SELECT current_setting('mde.actor_issuer'::text, true) AS current_setting)) AND (identity_subject = ( SELECT current_setting('mde.actor_subject'::text,
    true) AS current_setting))));

CREATE POLICY "profile_writer_select" ON "public"."profiles"
  FOR SELECT
  TO "mde_profile_writer"
  USING
    (((identity_issuer = ( SELECT current_setting('mde.actor_issuer'::text, true) AS current_setting)) AND (identity_subject = ( SELECT current_setting('mde.actor_subject'::text,
    true) AS current_setting))));

CREATE POLICY "profile_writer_update" ON "public"."profiles"
  FOR UPDATE
  TO "mde_profile_writer"
  USING
    (((identity_issuer = ( SELECT current_setting('mde.actor_issuer'::text, true) AS current_setting)) AND (identity_subject = ( SELECT current_setting('mde.actor_subject'::text,
    true) AS current_setting))))
  WITH
    CHECK
    (((identity_issuer = ( SELECT current_setting('mde.actor_issuer'::text, true) AS current_setting)) AND (identity_subject = ( SELECT current_setting('mde.actor_subject'::text,
    true) AS current_setting))));

CREATE POLICY "profiles_business_self" ON "public"."profiles"
  FOR SELECT
  TO "mde_business_reader"
  USING ((id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "rental_images_reader" ON "public"."rental_listing_images"
  FOR SELECT
  TO "mde_rental_reader"
  USING (true);

CREATE POLICY "showings_business_self" ON "public"."showings"
  FOR SELECT
  TO "mde_business_reader"
  USING ((EXISTS ( SELECT 1
   FROM public.leads l
  WHERE (l.id = showings.lead_id))));

CREATE POLICY "user_roles_business_self" ON "public"."user_roles"
  FOR SELECT
  TO "mde_business_reader"
  USING ((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

COMMENT ON TABLE "mde_private"."profile_issuers" IS 'Restricted database login to native identity issuer binding.';

COMMENT ON TABLE "mde_private"."profile_provision_audit" IS 'Append-only successful profile provisioning receipts.';

COMMENT ON TABLE "mde_private"."user_role_events" IS 'Private append-only business role change audit.';

COMMENT ON TABLE "public"."apartments" IS 'Canonical rental inventory with factual listing details.';

COMMENT ON TABLE "public"."idempotency_keys" IS 'Actor-scoped transaction receipts preventing duplicate requests.';

COMMENT ON TABLE "public"."landlord_profiles" IS 'Property owners and rental brokers.';

COMMENT ON TABLE "public"."leads" IS 'Customer viewing inquiries assigned to the listing broker.';

COMMENT ON TABLE "public"."neighborhoods" IS 'Canonical rental location reference data.';

COMMENT ON TABLE "public"."partner_members" IS 'Business membership and staff roles.';

COMMENT ON TABLE "public"."partners" IS 'Businesses and rental agencies.';

COMMENT ON TABLE "public"."profiles" IS 'Canonical native OpenBot customer identity.';

COMMENT ON TABLE "public"."rental_listing_images" IS 'Ordered rental listing photo references.';

COMMENT ON TABLE "public"."rental_listing_sources" IS 'Listing source provenance.';

COMMENT ON TABLE "public"."showings" IS 'Viewing requests linked to a customer lead and apartment.';

COMMENT ON TABLE "public"."user_roles" IS 'Business roles and their current grant state.';

REVOKE ALL ON FUNCTION "mde_private"."audit_user_role"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."audit_user_role"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."audit_user_role"() TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."business_actor_id"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."business_actor_id"() TO "mde_business_reader";

REVOKE ALL ON FUNCTION "mde_private"."business_actor_id"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."business_actor_id"() TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) TO "mde_profile_runtime";

REVOKE ALL ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) FROM "mde_profile_writer";

GRANT EXECUTE ON FUNCTION "mde_private"."ensure_profile"(text, text, text, text) TO "mde_profile_writer";

REVOKE ALL ON FUNCTION "mde_private"."prevent_role_history_removal"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."prevent_role_history_removal"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."prevent_role_history_removal"() TO "postgres";

REVOKE ALL ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) TO "mde_rental_reader";

REVOKE ALL ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."search_rentals"(text, numeric, text, integer, boolean, integer) TO "postgres";

REVOKE ALL ON FUNCTION "public"."mde_neighborhood_updated_at"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."mde_neighborhood_updated_at"() TO "postgres";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_business_reader";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_business_reader";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_profile_runtime";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_profile_runtime";

ALTER FUNCTION "mde_private"."ensure_profile"(text, text, text, text) OWNER TO "mde_profile_writer";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_profile_writer";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_profile_writer";

REVOKE ALL ON SCHEMA "mde_private" FROM "mde_rental_reader";

GRANT USAGE ON SCHEMA "mde_private" TO "mde_rental_reader";

REVOKE ALL ON SCHEMA "public" FROM "mde_business_reader";

GRANT USAGE ON SCHEMA "public" TO "mde_business_reader";

REVOKE ALL ON SCHEMA "public" FROM "mde_profile_writer";

GRANT USAGE ON SCHEMA "public" TO "mde_profile_writer";

REVOKE ALL ON SCHEMA "public" FROM "mde_rental_reader";

GRANT USAGE ON SCHEMA "public" TO "mde_rental_reader";

GRANT SELECT ON TABLE "mde_private"."profile_issuers" TO "mde_profile_writer";

GRANT INSERT ("profile_id") ON TABLE "mde_private"."profile_provision_audit" TO "mde_profile_writer";

GRANT SELECT ("amenities") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("bathrooms") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("bedrooms") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("currency") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("description") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("furnished") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("id") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("latitude") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("longitude") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("neighborhood_id") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("pet_friendly") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("price_monthly") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("size_sqm") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("source_url") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("title") ON TABLE "public"."apartments" TO "mde_rental_reader";

GRANT SELECT ("actor_id") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("completed_at") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("created_at") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("key") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("operation") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("response") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("apartment_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("assigned_agent_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("created_at") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("partner_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("status") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("updated_at") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("user_id") ON TABLE "public"."leads" TO "mde_business_reader";

REVOKE ALL ON TABLE "public"."neighborhoods" FROM "anon";

REVOKE ALL ("city") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("city") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ("id") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("id") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ("name") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("name") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ("slug") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("slug") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ON TABLE "public"."neighborhoods" FROM "authenticated";

REVOKE ALL ("city") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("city") ON TABLE "public"."neighborhoods" TO "authenticated";

REVOKE ALL ("id") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("id") ON TABLE "public"."neighborhoods" TO "authenticated";

REVOKE ALL ("name") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("name") ON TABLE "public"."neighborhoods" TO "authenticated";

REVOKE ALL ("slug") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("slug") ON TABLE "public"."neighborhoods" TO "authenticated";

GRANT SELECT ("city") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

GRANT SELECT ("id") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

GRANT SELECT ("name") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

GRANT SELECT ("slug") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

GRANT SELECT ("partner_id") ON TABLE "public"."partner_members" TO "mde_business_reader";

GRANT SELECT ("profile_id") ON TABLE "public"."partner_members" TO "mde_business_reader";

GRANT SELECT ("role") ON TABLE "public"."partner_members" TO "mde_business_reader";

GRANT SELECT ("display_name") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("landlord_profile_id") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("profile_id") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("type") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("full_name") ON TABLE "public"."profiles" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."profiles" TO "mde_business_reader";

GRANT INSERT ("email") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT INSERT ("full_name") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT INSERT ("identity_issuer"), SELECT ("identity_issuer") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT INSERT ("identity_subject"), SELECT ("identity_subject") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT SELECT ("id") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT SELECT ("updated_at"), UPDATE ("updated_at") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT SELECT ("id") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

GRANT SELECT ("listing_id") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

GRANT SELECT ("sort_order") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

GRANT SELECT ("storage_path") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

GRANT SELECT ("apartment_id") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("created_at") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("lead_id") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("scheduled_at") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("status") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("updated_at") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("expires_at") ON TABLE "public"."user_roles" TO "mde_business_reader";

GRANT SELECT ("revoked_at") ON TABLE "public"."user_roles" TO "mde_business_reader";

GRANT SELECT ("role") ON TABLE "public"."user_roles" TO "mde_business_reader";

GRANT SELECT ("user_id") ON TABLE "public"."user_roles" TO "mde_business_reader";
