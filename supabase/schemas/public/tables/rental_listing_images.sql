CREATE TABLE "public"."rental_listing_images" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "listing_id"   uuid                     NOT NULL,
  "storage_path" text                     NOT NULL,
  "source_url"   text,
  "sort_order"   integer                  NOT NULL DEFAULT 0,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "rental_listing_images_listing_id_fkey" FOREIGN KEY (listing_id) REFERENCES public.apartments(id) ON DELETE CASCADE,
  CONSTRAINT "rental_listing_images_listing_id_storage_path_key" UNIQUE (listing_id, storage_path),
  CONSTRAINT "rental_listing_images_pkey" PRIMARY KEY (id),
  CONSTRAINT "rental_listing_images_sort_order_check" CHECK ((sort_order >= 0)),
  CONSTRAINT "rental_listing_images_source_url_check" CHECK (((source_url IS NULL) OR (source_url ~ '^https://[^[:space:]]+$'::text))),
  CONSTRAINT "rental_listing_images_storage_path_check" CHECK ((btrim(storage_path) <> ''::text))
);

ALTER TABLE "public"."rental_listing_images"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX rental_listing_images_order ON public.rental_listing_images USING btree (listing_id, sort_order, id);

CREATE POLICY "rental_images_reader" ON "public"."rental_listing_images"
  FOR SELECT
  TO "mde_rental_reader"
  USING (true);

GRANT SELECT ("id") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

GRANT SELECT ("listing_id") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

GRANT SELECT ("sort_order") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

GRANT SELECT ("storage_path") ON TABLE "public"."rental_listing_images" TO "mde_rental_reader";

COMMENT ON TABLE "public"."rental_listing_images" IS 'Ordered rental listing photo references.';

REVOKE ALL ON TABLE "public"."rental_listing_images" FROM "anon", "authenticated", "service_role";
