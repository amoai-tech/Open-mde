CREATE TABLE "public"."leads" (
  "id"                uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"           uuid                     NOT NULL,
  "apartment_id"      uuid                     NOT NULL,
  "landlord_id"       uuid                     NOT NULL,
  "assigned_agent_id" uuid                     NOT NULL,
  "partner_id"        uuid,
  "assigned_partner_id"        uuid,
  "assigned_member_profile_id" uuid,
  "source"            text                     NOT NULL DEFAULT 'ask_mde'::text,
  "status"            text                     NOT NULL DEFAULT 'new'::text,
  "request_operation" text                     NOT NULL DEFAULT 'request_viewing'::text,
  "idempotency_key"   text                     NOT NULL,
  "created_at"        timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"        timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "leads_apartment_id_landlord_id_fkey" FOREIGN KEY (apartment_id, landlord_id) REFERENCES public.apartments(id, landlord_id) ON DELETE RESTRICT,
  CONSTRAINT "leads_assigned_member_pair" CHECK (((assigned_partner_id IS NULL) = (assigned_member_profile_id IS NULL))),
  CONSTRAINT "leads_id_apartment_id_key" UNIQUE (id, apartment_id),
  CONSTRAINT "leads_landlord_id_assigned_agent_id_fkey" FOREIGN KEY (landlord_id, assigned_agent_id) REFERENCES public.landlord_profiles(id, user_id) ON DELETE RESTRICT,
  CONSTRAINT "leads_pkey" PRIMARY KEY (id),
  CONSTRAINT "leads_request_operation_check" CHECK ((request_operation = 'request_viewing'::text)),
  CONSTRAINT "leads_source_check" CHECK ((btrim(source) <> ''::text)),
  CONSTRAINT "leads_status_check" CHECK ((status = ANY (ARRAY['new'::text, 'contacted'::text, 'qualified'::text, 'converted'::text, 'closed'::text, 'cancelled'::text]))),
  CONSTRAINT "leads_updated_at_check" CHECK (isfinite(updated_at)),
  CONSTRAINT "leads_user_id_request_operation_idempotency_key_fkey" FOREIGN KEY (user_id, request_operation, idempotency_key)
    REFERENCES public.idempotency_keys(actor_id, operation, key) ON DELETE RESTRICT,
  CONSTRAINT "leads_user_id_request_operation_idempotency_key_key" UNIQUE (user_id, request_operation, idempotency_key),
  CONSTRAINT "leads_partner_id_landlord_id_fkey" FOREIGN KEY (partner_id, landlord_id) REFERENCES public.partners(id, landlord_profile_id) ON DELETE RESTRICT,
  CONSTRAINT "leads_assigned_member_fkey" FOREIGN KEY (assigned_partner_id, assigned_member_profile_id)
    REFERENCES public.partner_members(partner_id, profile_id) ON DELETE RESTRICT,
  CONSTRAINT "leads_assigned_partner_landlord_fkey" FOREIGN KEY (assigned_partner_id, landlord_id)
    REFERENCES public.partners(id, landlord_profile_id) ON DELETE RESTRICT,
  CONSTRAINT "leads_assigned_partner_matches_lead" CHECK (((assigned_partner_id IS NULL) OR (assigned_partner_id = partner_id))),
  CONSTRAINT "leads_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT
);

ALTER TABLE "public"."leads"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX leads_apartment ON public.leads USING btree (apartment_id, landlord_id);

CREATE INDEX leads_assigned_member ON public.leads USING btree (assigned_partner_id, assigned_member_profile_id);

CREATE INDEX leads_broker ON public.leads USING btree (assigned_agent_id, created_at DESC);

CREATE INDEX leads_customer ON public.leads USING btree (user_id, created_at DESC);

CREATE INDEX leads_landlord ON public.leads USING btree (landlord_id, assigned_agent_id);

CREATE INDEX leads_partner ON public.leads USING btree (partner_id, landlord_id);

CREATE TRIGGER leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.mde_neighborhood_updated_at();

CREATE POLICY "leads_business_self" ON "public"."leads"
  FOR SELECT
  TO "mde_business_reader"
  USING
    (((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) OR ((assigned_agent_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND
    (EXISTS ( SELECT 1
   FROM public.user_roles r
  WHERE
    ((r.user_id = leads.assigned_agent_id) AND (r.role = ANY (ARRAY['broker'::text, 'owner'::text])) AND (r.revoked_at IS NULL) AND ((r.expires_at IS NULL) OR (r.expires_at >
    now())))))) OR ((assigned_member_profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND
    (EXISTS ( SELECT 1
   FROM public.partner_members m
  WHERE
    ((m.partner_id = leads.assigned_partner_id) AND (m.profile_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)) AND (m.revoked_at IS NULL)))))));

CREATE POLICY "leads_writer_insert" ON "public"."leads"
  FOR INSERT
  TO "mde_business_writer"
  WITH CHECK ((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

CREATE POLICY "leads_writer_select" ON "public"."leads"
  FOR SELECT
  TO "mde_business_writer"
  USING ((user_id = ( SELECT mde_private.business_actor_id() AS business_actor_id)));

GRANT SELECT ("apartment_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("assigned_agent_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("assigned_member_profile_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("assigned_partner_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("created_at") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("partner_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("status") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("updated_at") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("user_id") ON TABLE "public"."leads" TO "mde_business_reader";

GRANT SELECT ("assigned_agent_id", "apartment_id", "created_at", "id", "landlord_id", "status", "user_id") ON TABLE "public"."leads" TO "mde_business_writer";

GRANT INSERT ("apartment_id", "assigned_agent_id", "idempotency_key", "landlord_id", "partner_id", "request_operation", "source", "status", "user_id") ON TABLE "public"."leads" TO "mde_business_writer";

COMMENT ON TABLE "public"."leads" IS 'Customer viewing inquiries assigned to the listing broker.';

REVOKE ALL ON TABLE "public"."leads" FROM "anon", "authenticated", "service_role";
