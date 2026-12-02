#!/usr/bin/env bash
# SAN-1777 rental import rehearsal: owner bootstrap, 45 apartments, 500 photo
# references, idempotent replay, conflict rollback and canonical rental search.
set -euo pipefail
cd "$(dirname "$0")/../.."
roles=supabase/migrations/20261202041647_mde_business_roles.sql
test -f "$roles"
name="mde-rentals-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
docker run --rm -d --name "$name" -e POSTGRES_PASSWORD="$qa_password" \
  -e POSTGRES_DB=mde_rentals_qa \
  postgres@sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675 >/dev/null
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT
ready=false
for _ in $(seq 1 30); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d mde_rentals_qa; then ready=true; break; fi
  sleep 1
done
test "$ready" = true
sql() { docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_rentals_qa "$@"; }
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
SQL
sql -1 < supabase/probes/local_rls_bootstrap.sql
sql -1 < supabase/migrations/20261130205557_harden_data_api_default_permissions.sql
for migration in supabase/migrations/*.sql; do
  [[ "$(basename "$migration")" == 20261130205557_harden_data_api_default_permissions.sql ]] && continue
  sql -1 < "$migration"
done
test "$(sql -At -c 'select count(*) from public.apartments;')" = 0
test "$(sql -At -c 'select count(*) from public.neighborhoods;')" = 13

# One verified native owner profile, provisioned through the restricted runtime
# path, then the reviewed operator bootstrap. Synthetic identity, disposable DB.
sql <<'SQL'
grant mde_profile_runtime to postgres with inherit false, set true;
insert into mde_private.profile_issuers(runtime_login,issuer) values (session_user,'qa-owner-native');
set role mde_profile_runtime;
select mde_private.ensure_profile('qa-owner-native','qa-owner-subject','owner@example.invalid','QA owner');
reset role;
SQL
sql -v owner_issuer=qa-owner-native -v owner_subject=qa-owner-subject \
    -v owner_email=owner@example.invalid < supabase/import/bootstrap_mde_owner.sql
owner="$(sql -At -c "select id from public.landlord_profiles where display_name='MDE AI' and kind='agency';")"
test -n "$owner"

apt_import=supabase/import/import_legacy_rentals.sql
img_import=supabase/import/import_legacy_rental_images.sql
photos=supabase/import/rental_photos.csv

# The import refuses to run without exactly one canonical MDE AI agency owner.
sql -c "update public.landlord_profiles set display_name='QA not the owner' where id='$owner';" >/dev/null
if sql < "$apt_import" >/dev/null 2>&1; then
  echo 'Rental import accepted an absent owner' >&2; exit 1
fi
test "$(sql -At -c 'select count(*) from public.apartments;')" = 0
sql -c "update public.landlord_profiles set display_name='MDE AI' where id='$owner';" >/dev/null

# A conflicting row for a reviewed apartment ID aborts the whole import.
sql -c "insert into public.apartments (id,title,neighborhood_id,landlord_id,price_monthly,currency) values ('5247d1e6-407f-4822-969f-4f7799ef7124','QA conflict','20000000-0000-4000-8000-000000000002','$owner',1,'COP');" >/dev/null
if sql < "$apt_import" >/dev/null 2>&1; then echo 'Conflicting apartment id accepted' >&2; exit 1; fi
sql -c "delete from public.apartments where id='5247d1e6-407f-4822-969f-4f7799ef7124' and title='QA conflict';" >/dev/null
test "$(sql -At -c 'select count(*) from public.apartments;')" = 0

sql < "$apt_import"
test "$(sql -At -c 'select count(*) from public.apartments;')" = 45
test "$(sql -At -c "select count(*) from public.apartments where landlord_id='$owner';")" = 45
test "$(sql -At -c "select count(*) from public.apartments where neighborhood_id = '20000000-0000-4000-8000-0000000000ff';")" = 20
test "$(sql -At -c "select count(*) from public.apartments where neighborhood_id <> '20000000-0000-4000-8000-0000000000ff';")" = 25
test "$(sql -At -c 'select count(*) from public.neighborhoods;')" = 14
test "$(sql -At -c 'select count(*) from public.rental_listing_sources;')" = 7
test "$(sql -At -c 'select count(*) from public.apartments where source_url is not null;')" = 22
# The one legacy duplicate URL group stays two distinct apartments and stores
# no ambiguous provider search page as a listing URL.
test "$(sql -At -c "select count(*) from public.apartments where source_url = 'https://rentberry.com/co/apartments/s/antioquia-colombia/3-bed?page=8';")" = 0
test "$(sql -At -c 'select count(*) from (select source_url from public.apartments where source_url is not null group by 1 having count(*)>1) d;')" = 0
test "$(sql -At -c 'select count(*) from public.apartments where latitude is null and longitude is null;')" = 14
test "$(sql -At -c 'select count(*) from public.apartments where (latitude is null) <> (longitude is null);')" = 0
test "$(sql -At -c 'select count(*) from public.rental_listing_images;')" = 0
test "$(sql -At -c 'select count(*) from public.leads;')" = 0
test "$(sql -At -c 'select count(*) from public.showings;')" = 0
test "$(sql -At -c 'select count(*) from public.profiles;')" = 1
test "$(sql -At -c 'select count(*) from public.partners;')" = 1
test "$(sql -At -c 'select count(*) from public.partner_members;')" = 1

# Canonical search: Laureles, furnished, COP <= 3,000,000 returns the two real
# rows, both honestly without coordinates. The pending-location row keeps the 20
# unmatched-label apartments searchable without inventing a barrio.
test "$(sql -At -c "select count(*) from mde_private.search_rentals('laureles',3000000,'COP',null,true,50);")" = 2
test "$(sql -At -c "select count(*) from mde_private.search_rentals('laureles',3000000,'COP',null,true,50) where latitude is not null;")" = 0
test "$(sql -At -c "select count(*) from mde_private.search_rentals('location-pending-verification',null,'COP',null,null,50);")" = 20
test "$(sql -At -c "select count(*) from mde_private.search_rentals('laureles',3000000,'COP',null,true,50) where id in ('5247d1e6-407f-4822-969f-4f7799ef7124','d9e96fb4-2adf-4bb3-99d6-70c0692b6bb8');")" = 2

# Repeat is a no-op: same rows, same timestamps, no duplicates.
digest() { sql -At -c "select md5(jsonb_agg(to_jsonb(a) order by id)::text) from public.apartments a;"; }
before="$(digest)"
sql < "$apt_import" >/dev/null
test "$(digest)" = "$before"
test "$(sql -At -c 'select count(*) from public.apartments;')" = 45

# Photo references need staged bytes: with an empty listing-photos bucket the
# import must abort before writing a row.
sql -c 'create schema storage; create table storage.objects(bucket_id text, name text);'
if sql < "$img_import" >/dev/null 2>&1; then echo 'Photo import accepted missing bytes' >&2; exit 1; fi
test "$(sql -At -c 'select count(*) from public.rental_listing_images;')" = 0

# Stage exactly the reviewed manifest, then import 500 ordered references.
{
  printf '%s\n' 'insert into storage.objects(bucket_id,name) values'
  tail -n +2 "$photos" | cut -d, -f5 | sed "s/.*/('listing-photos','&')/" | paste -sd, -
  printf '%s\n' ';'
} | sql >/dev/null
test "$(sql -At -c "select count(*) from storage.objects where bucket_id='listing-photos';")" = 500

# A conflicting photo row aborts before any reference is written.
img_id="$(tail -n +2 "$photos" | cut -d, -f1 | head -1)"
img_listing="$(tail -n +2 "$photos" | cut -d, -f2 | head -1)"
img_path="$(tail -n +2 "$photos" | cut -d, -f5 | head -1)"
sql -c "insert into public.rental_listing_images (id,listing_id,storage_path,sort_order) values ('$img_id','$img_listing','$img_path',999);" >/dev/null
if sql < "$img_import" >/dev/null 2>&1; then echo 'Conflicting photo path accepted' >&2; exit 1; fi
sql -c "delete from public.rental_listing_images where id='$img_id';" >/dev/null
test "$(sql -At -c 'select count(*) from public.rental_listing_images;')" = 0

sql < "$img_import"
test "$(sql -At -c 'select count(*) from public.rental_listing_images;')" = 500
test "$(sql -At -c 'select count(distinct listing_id) from public.rental_listing_images;')" = 24
test "$(sql -At -c "select count(*) from public.rental_listing_images where storage_path like 'partner-assets/%';")" = 0
img_digest() { sql -At -c "select md5(jsonb_agg(to_jsonb(i) order by id)::text) from public.rental_listing_images i;"; }
ibefore="$(img_digest)"
sql < "$img_import" >/dev/null
test "$(img_digest)" = "$ibefore"
test "$(sql -At -c 'select count(*) from public.rental_listing_images;')" = 500

# Search now returns the ordered gallery for a listing with photos.
test "$(sql -At -c "select coalesce(array_length(image_paths,1),0) from mde_private.search_rentals(null,null,'USD',null,null,50) where id='56195e98-2e2e-5d3a-8e8f-9df810e3d9bf';")" = 76
echo 'Rental import: 45 apartments, one MDE owner, 13 canonical + 1 explicit pending location, 7 sources, 500 ordered photo references: PASS.'
echo 'Repeat, changed-row rollback, missing-byte refusal, duplicate-URL retention and canonical search: PASS.'
