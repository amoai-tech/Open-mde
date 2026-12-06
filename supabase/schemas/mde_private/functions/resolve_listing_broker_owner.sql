GRANT USAGE ON SCHEMA "mde_private" TO "mde_listing_resolver";

-- A restricted function owner needs temporary schema CREATE to receive ownership.
do $$
begin
  execute 'grant create on schema mde_private to mde_listing_resolver';
  execute 'alter function "mde_private"."resolve_listing_broker"(uuid) owner to mde_listing_resolver';
  execute 'revoke create on schema mde_private from mde_listing_resolver';
exception when others then
  execute 'revoke create on schema mde_private from mde_listing_resolver';
  raise;
end $$;
