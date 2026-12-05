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
  CONSTRAINT "user_roles_granted_by_fkey" FOREIGN KEY (granted_by) REFERENCES public.profiles(id) ON DELETE RESTRICT,
  CONSTRAINT "user_roles_pkey" PRIMARY KEY (id),
  CONSTRAINT "user_roles_role_check"
    CHECK ((role = ANY (ARRAY['user'::text, 'moderator'::text, 'admin'::text, 'super_admin'::text, 'broker'::text, 'owner'::text, 'organizer'::text]))),
  CONSTRAINT "user_roles_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT,
  CONSTRAINT "user_roles_user_id_role_key" UNIQUE (user_id, ROLE)
);

ALTER TABLE "public"."user_roles"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX user_roles_granted_by ON public.user_roles USING btree (granted_by);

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

CREATE POLICY "user_roles_business_self" ON "public"."user_roles"
  FOR SELECT
  TO "mde_business_reader"
  USING ((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "user_roles_writer_live_broker" ON "public"."user_roles"
  FOR SELECT
  TO "mde_business_writer"
  USING (((role = ANY (ARRAY['broker'::text, 'owner'::text])) AND (revoked_at IS NULL) AND ((expires_at IS NULL) OR (expires_at > now()))));

GRANT SELECT ("expires_at") ON TABLE "public"."user_roles" TO "mde_business_reader";

GRANT SELECT ("revoked_at") ON TABLE "public"."user_roles" TO "mde_business_reader";

GRANT SELECT ("role") ON TABLE "public"."user_roles" TO "mde_business_reader";

GRANT SELECT ("user_id") ON TABLE "public"."user_roles" TO "mde_business_reader";

GRANT SELECT ("expires_at", "revoked_at", "role", "user_id") ON TABLE "public"."user_roles" TO "mde_business_writer";

COMMENT ON TABLE "public"."user_roles" IS 'Business roles and their current grant state.';

REVOKE ALL ON TABLE "public"."user_roles" FROM "anon", "authenticated", "service_role";
