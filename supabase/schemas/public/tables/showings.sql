CREATE TABLE "public"."showings" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "lead_id"      uuid                     NOT NULL,
  "apartment_id" uuid                     NOT NULL,
  "scheduled_at" timestamp with time zone NOT NULL,
  "status"       text                     NOT NULL DEFAULT 'requested'::text,
  "renter_notes" text,
  "host_notes"   text,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "showings_lead_id_apartment_id_fkey" FOREIGN KEY (lead_id, apartment_id) REFERENCES public.leads(id, apartment_id) ON DELETE RESTRICT,
  CONSTRAINT "showings_lead_id_key" UNIQUE (lead_id),
  CONSTRAINT "showings_pkey" PRIMARY KEY (id),
  CONSTRAINT "showings_scheduled_at_check" CHECK (isfinite(scheduled_at)),
  CONSTRAINT "showings_status_check" CHECK ((status = ANY (ARRAY['requested'::text, 'confirmed'::text, 'completed'::text, 'cancelled'::text]))),
  CONSTRAINT "showings_updated_at_check" CHECK (isfinite(updated_at))
);

ALTER TABLE "public"."showings"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX showings_apartment_time ON public.showings USING btree (apartment_id, scheduled_at);

CREATE TRIGGER showings_updated_at
  BEFORE UPDATE ON public.showings
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE POLICY "showings_business_self" ON "public"."showings"
  FOR SELECT
  TO "mde_business_reader"
  USING ((EXISTS ( SELECT 1
   FROM public.leads l
  WHERE (l.id = showings.lead_id))));

CREATE POLICY "showings_writer_insert" ON "public"."showings"
  FOR INSERT
  TO "mde_business_writer"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.leads l
  WHERE ((l.id = showings.lead_id) AND (l.user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id))))));

CREATE POLICY "showings_writer_select" ON "public"."showings"
  FOR SELECT
  TO "mde_business_writer"
  USING ((EXISTS ( SELECT 1
   FROM public.leads l
  WHERE ((l.id = showings.lead_id) AND (l.user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id))))));

GRANT SELECT ("apartment_id") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("created_at") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("lead_id") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("scheduled_at") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("status") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("updated_at") ON TABLE "public"."showings" TO "mde_business_reader";

GRANT SELECT ("apartment_id", "id", "lead_id", "scheduled_at", "status") ON TABLE "public"."showings" TO "mde_business_writer";

GRANT INSERT ("apartment_id", "lead_id", "renter_notes", "scheduled_at", "status") ON TABLE "public"."showings" TO "mde_business_writer";

COMMENT ON TABLE "public"."showings" IS 'Viewing requests linked to a customer lead and apartment.';

REVOKE ALL ON TABLE "public"."showings" FROM "anon", "authenticated", "service_role";
