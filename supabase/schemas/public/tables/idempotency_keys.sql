CREATE TABLE "public"."idempotency_keys" (
  "actor_id"     uuid                     NOT NULL,
  "operation"    text                     NOT NULL,
  "key"          text                     NOT NULL,
  "request_hash" text                     NOT NULL,
  "response"     jsonb,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "completed_at" timestamp with time zone,
  CONSTRAINT "idempotency_keys_check1" CHECK (((completed_at IS NULL) OR (completed_at >= created_at))),
  CONSTRAINT "idempotency_keys_check" CHECK (((response IS NULL) = (completed_at IS NULL))),
  CONSTRAINT "idempotency_keys_key_check" CHECK ((((length(key) >= 1) AND (length(key) <= 200)) AND (btrim(key) <> ''::text))),
  CONSTRAINT "idempotency_keys_operation_check" CHECK ((((length(operation) >= 1) AND (length(operation) <= 100)) AND (btrim(operation) <> ''::text))),
  CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY (actor_id, operation, key),
  CONSTRAINT "idempotency_keys_request_hash_check" CHECK ((request_hash ~ '^[0-9a-f]{64}$'::text)),
  CONSTRAINT "idempotency_keys_response_check" CHECK (((response IS NULL) OR (jsonb_typeof(response) = 'object'::text))),
  CONSTRAINT "idempotency_keys_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES public.profiles(id) ON DELETE RESTRICT
);

ALTER TABLE "public"."idempotency_keys"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "idempotency_business_self" ON "public"."idempotency_keys"
  FOR SELECT
  TO "mde_business_reader"
  USING ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "idempotency_writer_insert" ON "public"."idempotency_keys"
  FOR INSERT
  TO "mde_business_writer"
  WITH CHECK ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "idempotency_writer_select" ON "public"."idempotency_keys"
  FOR SELECT
  TO "mde_business_writer"
  USING ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "idempotency_writer_update" ON "public"."idempotency_keys"
  FOR UPDATE
  TO "mde_business_writer"
  USING ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)))
  WITH CHECK ((actor_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

GRANT SELECT ("actor_id") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("completed_at") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("created_at") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("key") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("operation") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("response") ON TABLE "public"."idempotency_keys" TO "mde_business_reader";

GRANT SELECT ("actor_id", "completed_at", "key", "operation", "request_hash", "response") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

GRANT INSERT ("actor_id", "key", "operation", "request_hash") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

GRANT UPDATE ("completed_at", "response") ON TABLE "public"."idempotency_keys" TO "mde_business_writer";

COMMENT ON TABLE "public"."idempotency_keys" IS 'Actor-scoped transaction receipts preventing duplicate requests.';

REVOKE ALL ON TABLE "public"."idempotency_keys" FROM "anon", "authenticated", "service_role";
