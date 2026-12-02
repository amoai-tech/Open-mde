CREATE TABLE "mde_private"."user_role_events" (
  "id"             bigint                   GENERATED ALWAYS AS IDENTITY NOT NULL,
  "user_role_id"   uuid                     NOT NULL,
  "actor_id"       uuid,
  "maintenance"    boolean                  NOT NULL DEFAULT false,
  "runtime_login"  name                     NOT NULL DEFAULT SESSION_USER,
  "action"         text                     NOT NULL,
  "previous_state" jsonb,
  "new_state"      jsonb                    NOT NULL,
  "occurred_at"    timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT "user_role_events_action_check" CHECK ((action = ANY (ARRAY['grant'::text, 'revoke'::text, 'restore'::text, 'change'::text]))),
  CONSTRAINT "user_role_events_check" CHECK ((maintenance = (actor_id IS NULL))),
  CONSTRAINT "user_role_events_pkey" PRIMARY KEY (id),
  CONSTRAINT "user_role_events_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES public.profiles(id) ON DELETE RESTRICT,
  CONSTRAINT "user_role_events_user_role_id_fkey" FOREIGN KEY (user_role_id) REFERENCES public.user_roles(id) ON DELETE RESTRICT
);

ALTER TABLE "mde_private"."user_role_events"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX user_role_events_actor ON mde_private.user_role_events USING btree (actor_id);

CREATE INDEX user_role_events_role ON mde_private.user_role_events USING btree (user_role_id, id);

CREATE TRIGGER user_role_events_immutable
  BEFORE DELETE OR UPDATE ON mde_private.user_role_events
  FOR EACH ROW
  EXECUTE FUNCTION mde_private.prevent_role_history_removal();

CREATE TRIGGER user_role_events_no_truncate
  BEFORE TRUNCATE ON mde_private.user_role_events
  FOR EACH STATEMENT
  EXECUTE FUNCTION mde_private.prevent_role_history_removal();

COMMENT ON TABLE "mde_private"."user_role_events" IS 'Private append-only business role change audit.';
