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
    (((identity_issuer = (SELECT current_setting('mde.actor_issuer'::text, true))) AND (identity_subject = (SELECT current_setting('mde.actor_subject'::text, true)))));

CREATE POLICY "profile_resolver_select" ON "public"."profiles"
  FOR SELECT
  TO "mde_actor_resolver_owner"
  USING
    ((identity_issuer = 'mde-native-development'::text)
    AND (identity_issuer = (SELECT current_setting('mde.actor_issuer'::text, true)))
    AND (identity_subject = (SELECT current_setting('mde.actor_subject'::text, true))));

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

GRANT SELECT ("full_name") ON TABLE "public"."profiles" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."profiles" TO "mde_business_reader";

GRANT INSERT ("email") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT INSERT ("full_name") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT INSERT ("identity_issuer"), SELECT ("identity_issuer") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT INSERT ("identity_subject"), SELECT ("identity_subject") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT SELECT ("id") ON TABLE "public"."profiles" TO "mde_profile_writer";

GRANT SELECT ("updated_at"), UPDATE ("updated_at") ON TABLE "public"."profiles" TO "mde_profile_writer";

COMMENT ON TABLE "public"."profiles" IS 'Canonical native OpenBot customer identity.';

REVOKE ALL ON TABLE "public"."profiles" FROM "anon", "authenticated", "service_role";

GRANT SELECT ("id", "identity_issuer", "identity_subject") ON TABLE "public"."profiles" TO "mde_actor_resolver_owner";
