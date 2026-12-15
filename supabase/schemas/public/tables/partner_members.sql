CREATE TABLE "public"."partner_members" (
  "partner_id" uuid                     NOT NULL,
  "profile_id" uuid                     NOT NULL,
  "role"       text                     NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "partner_members_pkey" PRIMARY KEY (partner_id, profile_id),
  CONSTRAINT "partner_members_revoked_check" CHECK (((revoked_at IS NULL) OR (revoked_at >= created_at))),
  CONSTRAINT "partner_members_role_check" CHECK ((role = ANY (ARRAY['owner'::text, 'manager'::text, 'agent'::text, 'member'::text]))),
  CONSTRAINT "partner_members_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "partner_members_partner_id_fkey" FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE RESTRICT,
  CONSTRAINT "partner_members_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE RESTRICT
);

ALTER TABLE "public"."partner_members"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX partner_members_profile ON public.partner_members USING btree (profile_id, partner_id);

CREATE TRIGGER partner_members_updated_at
  BEFORE UPDATE ON public.partner_members
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE POLICY "partner_members_business_self" ON "public"."partner_members"
  FOR SELECT
  TO "mde_business_reader"
  USING ((profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

GRANT SELECT ("partner_id") ON TABLE "public"."partner_members" TO "mde_business_reader";

GRANT SELECT ("profile_id") ON TABLE "public"."partner_members" TO "mde_business_reader";

GRANT SELECT ("revoked_at") ON TABLE "public"."partner_members" TO "mde_business_reader";

GRANT SELECT ("role") ON TABLE "public"."partner_members" TO "mde_business_reader";

COMMENT ON TABLE "public"."partner_members" IS 'Business membership and staff roles.';

REVOKE ALL ON TABLE "public"."partner_members" FROM "anon", "authenticated", "service_role";
