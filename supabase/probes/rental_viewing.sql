-- SAN-1761 viewing transaction probe.
-- Disposable PostgreSQL only. Never run against hosted or native databases.
-- Writes run as the restricted runtime login; direct table assertions run only
-- as the migration owner or through the reader role that holds the grants.

\set ON_ERROR_STOP on

-- Seed synthetic fixtures as the migration owner.
insert into public.profiles(id, identity_issuer, identity_subject, email, full_name) values
  ('11111111-1111-4111-8111-111111111111', 'qa-viewing', 'customer-a', 'a@example.invalid', 'Customer A'),
  ('22222222-2222-4222-8222-222222222222', 'qa-viewing', 'customer-b', 'b@example.invalid', 'Customer B'),
  ('33333333-3333-4333-8333-333333333333', 'qa-viewing', 'owner-broker', 'owner@example.invalid', 'Owner Broker'),
  ('44444444-4444-4444-8444-444444444444', 'qa-viewing', 'agency-agent', 'agent@example.invalid', 'Agency Agent'),
  ('55555555-5555-4555-8555-555555555555', 'qa-viewing', 'outsider', 'outsider@example.invalid', 'Outsider');

select set_config('mde.role_maintenance', 'on', false);
insert into public.user_roles(user_id, role) values
  ('33333333-3333-4333-8333-333333333333', 'owner'),
  ('44444444-4444-4444-8444-444444444444', 'broker');
select set_config('mde.role_maintenance', 'off', false);

insert into public.landlord_profiles(id, user_id, kind, display_name)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333', 'agency', 'QA Rentals');

insert into public.partners(id, profile_id, landlord_profile_id, type, display_name)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '33333333-3333-4333-8333-333333333333',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'agency', 'QA Rentals');

insert into public.partner_members(partner_id, profile_id, role)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '44444444-4444-4444-8444-444444444444', 'agent');

insert into public.neighborhoods(id, slug, name, city)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'qa-laureles', 'Laureles', 'Medellín');

insert into public.apartments(id, title, description, neighborhood_id, landlord_id, bedrooms, bathrooms,
                              size_sqm, furnished, price_monthly, currency, amenities, pet_friendly,
                              latitude, longitude, source_url)
values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'QA Laureles two-bedroom', 'Synthetic probe listing',
   'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   2, 2, 80, true, 2400000, 'COP', array['balcony','gym'], true, 6.2442, -75.5812, null),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'QA Laureles studio', 'Synthetic probe listing two',
   'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   1, 1, 42, true, 1900000, 'COP', array['balcony'], false, null, null, null);

do $$ begin
  if (select count(*) from public.leads) <> 0 then raise exception 'expected empty leads'; end if;
  if (select count(*) from public.idempotency_keys) <> 0 then raise exception 'expected empty receipts'; end if;
end $$;

-- Trusted application boundary: the runtime login, no table privileges.
set session authorization mde_business_login;

do $$
declare v_failed boolean := false;
begin
  perform set_config('mde.business_actor_id', '', false);
  begin
    perform mde_private.request_viewing(
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      '2026-12-10 15:00:00-05'::timestamptz, 'Balcony please', 'rv:no-actor');
  exception when sqlstate '28000' then v_failed := true;
  end;
  if not v_failed then raise exception 'missing actor accepted'; end if;
end $$;

select set_config('mde.business_actor_id', '11111111-1111-4111-8111-111111111111', false);

do $$
declare v_receipt jsonb;
begin
  v_receipt := mde_private.request_viewing(
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    '2026-12-10 15:00:00-05'::timestamptz, 'Balcony please', 'rv:probe-1');
  if (v_receipt->>'status') <> 'requested' then raise exception 'unexpected status %', v_receipt; end if;
  if v_receipt->>'idempotent_replay' <> 'false' then raise exception 'first call replayed'; end if;
end $$;

do $$
declare v_replay jsonb;
begin
  v_replay := mde_private.request_viewing(
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    '2026-12-10 15:00:00-05'::timestamptz, 'Balcony please', 'rv:probe-1');
  if (v_replay->>'idempotent_replay') <> 'true' then raise exception 'replay not detected'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      '2026-12-11 15:00:00-05'::timestamptz, 'Balcony please', 'rv:probe-1');
  exception when sqlstate 'P0001' then v_failed := true;
  end;
  if not v_failed then raise exception 'changed payload accepted'; end if;
end $$;

reset session authorization;

do $$ begin
  if (select count(*) from public.leads) <> 1 then raise exception 'expected one lead'; end if;
  if (select count(*) from public.showings) <> 1 then raise exception 'expected one showing'; end if;
  if (select count(*) from public.idempotency_keys) <> 1 then raise exception 'expected one receipt'; end if;
end $$;

-- A retry after the requested appointment time has passed still returns the
-- original receipt. Seed a completed receipt for a past instant, then replay it.
insert into public.idempotency_keys(actor_id, operation, key, request_hash, response, completed_at)
values (
  '11111111-1111-4111-8111-111111111111', 'request_viewing', 'rv:expired-1',
  encode(sha256(convert_to(
    'v1|request_viewing|dddddddd-dddd-4ddd-8ddd-dddddddddddd|' ||
    to_char('2026-01-01 10:00:00-05'::timestamptz at time zone 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|Expired retry', 'UTF8')), 'hex'),
  jsonb_build_object(
    'lead_id', '12121212-1212-4212-8212-121212121212',
    'showing_id', '13131313-1313-4313-8313-131313131313',
    'apartment_id', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'scheduled_at', '2026-01-01 10:00:00-05'::timestamptz,
    'status', 'requested'),
  clock_timestamp()
);

set session authorization mde_business_login;
select set_config('mde.business_actor_id', '11111111-1111-4111-8111-111111111111', false);
do $$
declare v_replay jsonb;
begin
  v_replay := mde_private.request_viewing(
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    '2026-01-01 10:00:00-05'::timestamptz, 'Expired retry', 'rv:expired-1');
  if (v_replay->>'idempotent_replay') <> 'true' then
    raise exception 'expired receipt was not replayed';
  end if;
  if (v_replay->>'lead_id') <> '12121212-1212-4212-8212-121212121212' then
    raise exception 'expired replay returned a different receipt';
  end if;
end $$;
reset session authorization;

do $$ begin
  if (select count(*) from public.leads) <> 1 then raise exception 'expired replay created a lead'; end if;
  if (select count(*) from public.showings) <> 1 then raise exception 'expired replay created a showing'; end if;
  if (select count(*) from public.idempotency_keys) <> 2 then raise exception 'expired replay created a receipt'; end if;
end $$;

-- Customer A reads exactly one viewing through the reader role; B reads zero.
set session authorization mde_business_login;
select set_config('mde.business_actor_id', '11111111-1111-4111-8111-111111111111', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from mde_private.list_my_viewings()) <> 1 then
    raise exception 'customer A expected one viewing';
  end if;
end $$;
reset role;

select set_config('mde.business_actor_id', '22222222-2222-4222-8222-222222222222', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from mde_private.list_my_viewings()) <> 0 then
    raise exception 'customer B saw another customer viewing';
  end if;
end $$;
reset role;

-- Direct table reads and writer-role escalation are denied to the login.
select set_config('mde.business_actor_id', '11111111-1111-4111-8111-111111111111', false);
do $$
declare v_failed boolean := false;
begin
  begin perform 1 from public.leads limit 1;
  exception when insufficient_privilege then v_failed := true; end;
  if not v_failed then raise exception 'login can read leads directly'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin execute 'set local role mde_business_writer';
  exception when insufficient_privilege then v_failed := true; end;
  if not v_failed then raise exception 'login can SET the writer role'; end if;
end $$;

reset session authorization;

-- Agency fixture: a lead assigned to a partner member, inserted by the owner
-- because the first slice exposes only the owner-as-broker write path.
insert into public.idempotency_keys(actor_id, operation, key, request_hash)
values ('11111111-1111-4111-8111-111111111111', 'request_viewing', 'agency-1', repeat('a', 64));

insert into public.leads(user_id, apartment_id, landlord_id, assigned_agent_id, partner_id,
                         assigned_partner_id, assigned_member_profile_id, source, status,
                         request_operation, idempotency_key)
values ('11111111-1111-4111-8111-111111111111', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        '44444444-4444-4444-8444-444444444444', 'ask_mde', 'new', 'request_viewing', 'agency-1');

insert into public.showings(lead_id, apartment_id, scheduled_at, status)
select id, apartment_id, '2026-12-12 11:00:00-05'::timestamptz, 'requested'
from public.leads where idempotency_key = 'agency-1';

-- Owner-broker sees both leads.
set session authorization mde_business_login;
select set_config('mde.business_actor_id', '33333333-3333-4333-8333-333333333333', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 2 then
    raise exception 'owner-broker expected two assigned leads';
  end if;
end $$;
reset role;

-- Outsider sees none.
select set_config('mde.business_actor_id', '55555555-5555-4555-8555-555555555555', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 0 then raise exception 'outsider saw leads'; end if;
end $$;
reset role;

-- Agency member sees only the assigned agency lead.
select set_config('mde.business_actor_id', '44444444-4444-4444-8444-444444444444', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 1 then
    raise exception 'agency member expected one lead';
  end if;
  if (select count(*) from public.showings) <> 1 then
    raise exception 'agency member expected one showing';
  end if;
end $$;
reset role;
reset session authorization;

-- Revocation stops access while the row remains.
update public.partner_members set revoked_at = clock_timestamp()
where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  and profile_id = '44444444-4444-4444-8444-444444444444';

set session authorization mde_business_login;
select set_config('mde.business_actor_id', '44444444-4444-4444-8444-444444444444', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 0 then
    raise exception 'revoked member still sees leads';
  end if;
  if not exists (
    select 1 from public.partner_members
    where profile_id = '44444444-4444-4444-8444-444444444444'
      and revoked_at is not null
  ) then
    raise exception 'revocation row missing';
  end if;
end $$;
reset role;
reset session authorization;

-- Hard delete is refused while an assignment references the member.
do $$
declare v_failed boolean := false;
begin
  begin
    delete from public.partner_members
    where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      and profile_id = '44444444-4444-4444-8444-444444444444';
  exception when foreign_key_violation then v_failed := true;
  end;
  if not v_failed then raise exception 'member delete with assignment was allowed'; end if;
end $$;

-- Explicit reassignment first, then the delete succeeds.
update public.leads
set assigned_partner_id = null, assigned_member_profile_id = null
where idempotency_key = 'agency-1';

delete from public.partner_members
where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  and profile_id = '44444444-4444-4444-8444-444444444444';

-- Rollback: a forced showing failure leaves no receipt, lead or showing.
create or replace function public.qa_fail_showing()
returns trigger language plpgsql as $$
begin
  raise exception 'qa rollback' using errcode = 'P0001';
end $$;

create trigger qa_fail_showing before insert on public.showings
for each row execute function public.qa_fail_showing();

set session authorization mde_business_login;
select set_config('mde.business_actor_id', '11111111-1111-4111-8111-111111111111', false);
do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      '2026-12-13 15:00:00-05'::timestamptz, 'Rollback probe', 'rv:rollback-1');
  exception when sqlstate 'P0001' then
    if sqlerrm = 'qa rollback' then v_failed := true; else raise; end if;
  end;
  if not v_failed then raise exception 'forced failure did not surface'; end if;
end $$;
reset session authorization;

drop trigger qa_fail_showing on public.showings;
drop function public.qa_fail_showing();

do $$ begin
  if exists (select 1 from public.idempotency_keys where key = 'rv:rollback-1') then
    raise exception 'rollback left a receipt';
  end if;
  if exists (select 1 from public.leads where idempotency_key = 'rv:rollback-1') then
    raise exception 'rollback left a lead';
  end if;
end $$;

-- Search and detail run as the rental reader.
set session authorization mde_business_login;
set role mde_rental_reader;

do $$ begin
  if (select count(*) from mde_private.search_rentals('missing-area', null, 'COP', null, null, 10)) <> 0 then
    raise exception 'empty search returned rows';
  end if;
  if (select count(*) from mde_private.search_rentals('qa-laureles', 2500000, 'COP', 2, true, 10)) <> 1 then
    raise exception 'filtered search expected one row';
  end if;
  if (select count(*) from mde_private.get_rental_details('dddddddd-dddd-4ddd-8ddd-dddddddddddd')) <> 1 then
    raise exception 'detail lookup failed';
  end if;
  if (select count(*) from mde_private.get_rental_details('99999999-9999-4999-8999-999999999999')) <> 0 then
    raise exception 'unknown detail returned a row';
  end if;
end $$;

reset role;
reset session authorization;

do $$ begin
  if (select count(*) from public.leads) <> 2 then raise exception 'unexpected final lead count'; end if;
  if (select count(*) from public.showings) <> 2 then raise exception 'unexpected final showing count'; end if;
  if (select count(*) from public.idempotency_keys) <> 3 then raise exception 'unexpected final receipt count'; end if;
end $$;

select 'RENTAL VIEWING PROBE: PASS' as result;
