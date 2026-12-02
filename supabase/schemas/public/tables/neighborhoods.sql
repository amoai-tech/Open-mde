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

CREATE INDEX idx_neighborhoods_city ON public.neighborhoods USING btree (city);

CREATE INDEX idx_neighborhoods_name ON public.neighborhoods USING btree (name);

CREATE TRIGGER neighborhoods_updated_at
  BEFORE UPDATE ON public.neighborhoods
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE POLICY "neighborhoods_discovery" ON "public"."neighborhoods"
  FOR SELECT
  TO "anon", "authenticated"
  USING (true);

CREATE POLICY "neighborhoods_rental_reader" ON "public"."neighborhoods"
  FOR SELECT
  TO "mde_rental_reader"
  USING (true);

REVOKE ALL ON TABLE "public"."neighborhoods" FROM "anon";

REVOKE ALL ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("city") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

GRANT SELECT ("id") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

GRANT SELECT ("name") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

GRANT SELECT ("slug") ON TABLE "public"."neighborhoods" TO "mde_rental_reader";

COMMENT ON TABLE "public"."neighborhoods" IS 'Canonical rental location reference data.';

REVOKE ALL ("city") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("city") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ("id") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("id") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ("name") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("name") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ("slug") ON TABLE "public"."neighborhoods" FROM "anon";

GRANT SELECT ("slug") ON TABLE "public"."neighborhoods" TO "anon";

REVOKE ALL ("city") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("city") ON TABLE "public"."neighborhoods" TO "authenticated";

REVOKE ALL ("id") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("id") ON TABLE "public"."neighborhoods" TO "authenticated";

REVOKE ALL ("name") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("name") ON TABLE "public"."neighborhoods" TO "authenticated";

REVOKE ALL ("slug") ON TABLE "public"."neighborhoods" FROM "authenticated";

GRANT SELECT ("slug") ON TABLE "public"."neighborhoods" TO "authenticated";

REVOKE ALL ON TABLE "public"."neighborhoods" FROM "service_role";
