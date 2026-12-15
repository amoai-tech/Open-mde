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
  CONSTRAINT "apartments_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "apartments_landlord_id_fkey" FOREIGN KEY (landlord_id) REFERENCES public.landlord_profiles(id) ON DELETE RESTRICT,
  CONSTRAINT "apartments_neighborhood_id_fkey" FOREIGN KEY (neighborhood_id) REFERENCES public.neighborhoods(id) ON DELETE RESTRICT,
  CONSTRAINT "apartments_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT "apartments_source_key_fkey" FOREIGN KEY (source_key) REFERENCES public.rental_listing_sources(source_key) ON DELETE RESTRICT
);

ALTER TABLE "public"."apartments"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX apartments_landlord ON public.apartments USING btree (landlord_id);

CREATE INDEX apartments_search_budget ON public.apartments USING btree (neighborhood_id, currency, price_monthly, id);

CREATE TRIGGER apartments_updated_at
  BEFORE UPDATE ON public.apartments
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE POLICY "apartments_rental_reader" ON "public"."apartments"
  FOR SELECT
  TO "mde_rental_reader"
  USING (true);

CREATE POLICY "apartments_listing_resolver" ON "public"."apartments"
  FOR SELECT
  TO "mde_listing_resolver"
  USING (true);

GRANT SELECT ("id", "landlord_id") ON TABLE "public"."apartments" TO "mde_listing_resolver";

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

GRANT SELECT ("updated_at") ON TABLE "public"."apartments" TO "mde_rental_reader";

COMMENT ON TABLE "public"."apartments" IS 'Canonical rental inventory with factual listing details.';

REVOKE ALL ON TABLE "public"."apartments" FROM "anon", "authenticated", "service_role";
