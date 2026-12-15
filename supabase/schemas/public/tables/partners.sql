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
  CONSTRAINT "partners_landlord_profile_id_profile_id_fkey" FOREIGN KEY (landlord_profile_id, profile_id) REFERENCES public.landlord_profiles(id, user_id) ON DELETE RESTRICT,
  CONSTRAINT "partners_pkey" PRIMARY KEY (id),
  CONSTRAINT "partners_type_check"
    CHECK ((type = ANY (ARRAY['host'::text, 'venue'::text, 'broker'::text, 'sponsor'::text, 'agency'::text, 'vendor'::text, 'tour'::text, 'creator'::text, 'developer'::text]))),
  CONSTRAINT "partners_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "partners_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE RESTRICT
);

ALTER TABLE "public"."partners"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX partners_profile ON public.partners USING btree (profile_id);

CREATE TRIGGER partners_updated_at
  BEFORE UPDATE ON public.partners
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE POLICY "partners_business_self" ON "public"."partners"
  FOR SELECT
  TO "mde_business_reader"
  USING (((profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) OR (EXISTS ( SELECT 1
   FROM public.partner_members m
  WHERE ((m.partner_id = partners.id) AND (m.profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND (m.revoked_at IS NULL))))));

GRANT SELECT ("display_name") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("landlord_profile_id") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("profile_id") ON TABLE "public"."partners" TO "mde_business_reader";

GRANT SELECT ("type") ON TABLE "public"."partners" TO "mde_business_reader";

COMMENT ON TABLE "public"."partners" IS 'Businesses and rental agencies.';

REVOKE ALL ON TABLE "public"."partners" FROM "anon", "authenticated", "service_role";
