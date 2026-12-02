CREATE TABLE "mde_private"."profile_provision_audit" (
  "id"            uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "profile_id"    uuid                     NOT NULL,
  "runtime_login" name                     NOT NULL DEFAULT SESSION_USER,
  "occurred_at"   timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT "profile_provision_audit_pkey" PRIMARY KEY (id),
  CONSTRAINT "profile_provision_audit_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES public.profiles(id)
);

ALTER TABLE "mde_private"."profile_provision_audit"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profile_audit_insert" ON "mde_private"."profile_provision_audit"
  FOR INSERT
  TO "mde_profile_writer"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles p
  WHERE (p.id = profile_provision_audit.profile_id))));

GRANT INSERT ("profile_id") ON TABLE "mde_private"."profile_provision_audit" TO "mde_profile_writer";

COMMENT ON TABLE "mde_private"."profile_provision_audit" IS 'Append-only successful profile provisioning receipts.';
