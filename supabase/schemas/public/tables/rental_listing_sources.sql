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

COMMENT ON TABLE "public"."rental_listing_sources" IS 'Listing source provenance.';

REVOKE ALL ON TABLE "public"."rental_listing_sources" FROM "anon", "authenticated", "service_role";
