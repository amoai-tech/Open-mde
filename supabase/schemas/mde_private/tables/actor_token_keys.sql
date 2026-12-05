CREATE TABLE "mde_private"."actor_token_keys" (
  "id"         text                     NOT NULL DEFAULT 'primary'::text,
  "secret"     text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "actor_token_keys_pkey" PRIMARY KEY (id),
  CONSTRAINT "actor_token_keys_secret_check" CHECK ((length(secret) >= 32) AND (length(secret) <= 256))
);

ALTER TABLE "mde_private"."actor_token_keys"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "actor_token_keys_writer" ON "mde_private"."actor_token_keys"
  FOR SELECT
  TO "mde_business_writer"
  USING (true);

GRANT SELECT ("created_at", "secret") ON TABLE "mde_private"."actor_token_keys" TO "mde_business_writer";

REVOKE ALL ON TABLE "mde_private"."actor_token_keys" FROM PUBLIC, "anon", "authenticated", "service_role", "mde_business_reader", "mde_rental_reader";

COMMENT ON TABLE "mde_private"."actor_token_keys" IS 'Server-held HMAC key for verified MDE actor tokens; no runtime login access.';
