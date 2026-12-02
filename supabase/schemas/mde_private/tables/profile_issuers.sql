CREATE TABLE "mde_private"."profile_issuers" (
  "runtime_login" name NOT NULL,
  "issuer"        text NOT NULL,
  CONSTRAINT "profile_issuers_issuer_check" CHECK (((length(issuer) >= 1) AND (length(issuer) <= 256))),
  CONSTRAINT "profile_issuers_pkey" PRIMARY KEY (runtime_login)
);

ALTER TABLE "mde_private"."profile_issuers"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profile_issuer_lookup" ON "mde_private"."profile_issuers"
  FOR SELECT
  TO "mde_profile_writer"
  USING ((runtime_login = SESSION_USER));

GRANT SELECT ON TABLE "mde_private"."profile_issuers" TO "mde_profile_writer";

COMMENT ON TABLE "mde_private"."profile_issuers" IS 'Restricted database login to native identity issuer binding.';
