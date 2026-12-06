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
  CONSTRAINT "landlord_profiles_user_id_key" UNIQUE (user_id),
  CONSTRAINT "landlord_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT
);

ALTER TABLE "public"."landlord_profiles"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "landlord_profiles_listing_resolver" ON "public"."landlord_profiles"
  FOR SELECT
  TO "mde_listing_resolver"
  USING (true);

GRANT SELECT ("id", "user_id") ON TABLE "public"."landlord_profiles" TO "mde_listing_resolver";

CREATE TRIGGER landlord_profiles_updated_at
  BEFORE UPDATE ON public.landlord_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

COMMENT ON TABLE "public"."landlord_profiles" IS 'Property owners and rental brokers.';

REVOKE ALL ON TABLE "public"."landlord_profiles" FROM "anon", "authenticated", "service_role";
