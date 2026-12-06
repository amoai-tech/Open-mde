GRANT USAGE ON SCHEMA "mde_private" TO "mde_listing_resolver";

-- A restricted function owner needs temporary schema CREATE to receive ownership.
grant create on schema mde_private to mde_listing_resolver;
ALTER FUNCTION "mde_private"."resolve_listing_broker"(uuid) OWNER TO "mde_listing_resolver";
revoke create on schema mde_private from mde_listing_resolver;
