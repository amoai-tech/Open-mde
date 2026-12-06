CREATE TABLE "mde_private"."actor_token_keys" (
  "id"         text                     NOT NULL DEFAULT 'primary'::text,
  "secret"     text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "actor_token_keys_pkey" PRIMARY KEY (id),
  CONSTRAINT "actor_token_keys_secret_check" CHECK ((length(secret) >= 32) AND (length(secret) <= 256)),
  CONSTRAINT "actor_token_keys_primary" CHECK (id = 'primary'::text)
);

ALTER TABLE "mde_private"."actor_token_keys"
  ENABLE ROW LEVEL SECURITY;

-- Only the non-login token verifier may read the key. The business writer and
-- every runtime login are denied by both the policy and the column grant.
CREATE POLICY "actor_token_keys_verifier" ON "mde_private"."actor_token_keys"
  FOR SELECT
  TO "mde_token_verifier"
  USING (true);

GRANT SELECT ("secret") ON TABLE "mde_private"."actor_token_keys" TO "mde_token_verifier";

REVOKE ALL ON TABLE "mde_private"."actor_token_keys" FROM PUBLIC, "anon", "authenticated", "service_role", "mde_business_reader", "mde_rental_reader", "mde_business_writer";

COMMENT ON TABLE "mde_private"."actor_token_keys" IS 'Server-held HMAC key read only by mde_token_verifier; no writer or runtime login access.';
