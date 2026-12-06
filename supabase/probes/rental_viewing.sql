-- SAN-1761 viewing transaction probe.
-- Disposable PostgreSQL only. Never run against hosted or native databases.
-- Writes run as the restricted runtime login; the login holds only the public
-- rental reader role and EXECUTE on the two token-verified functions.

\set ON_ERROR_STOP on

create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;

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

insert into public.landlord_profiles(id, user_id, kind, display_name) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333', 'agency', 'QA Rentals'),
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', '55555555-5555-4555-8555-555555555555', 'agency', 'Other Rentals');

insert into public.partners(id, profile_id, landlord_profile_id, type, display_name) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '33333333-3333-4333-8333-333333333333',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'agency', 'QA Rentals'),
  ('abababab-abab-4bab-8bab-abababababab', '55555555-5555-4555-8555-555555555555',
   'ffffffff-ffff-4fff-8fff-ffffffffffff', 'agency', 'Other Rentals');

insert into public.partner_members(partner_id, profile_id, role) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '44444444-4444-4444-8444-444444444444', 'agent'),
  ('abababab-abab-4bab-8bab-abababababab', '55555555-5555-4555-8555-555555555555', 'agent');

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

insert into mde_private.actor_token_keys(id, secret)
values ('primary', 'qa-actor-token-secret-0123456789abcdef');

create table public.qa_params as
select date_trunc('second', clock_timestamp()) + interval '2 days' as future_at,
       date_trunc('second', clock_timestamp()) - interval '2 days' as past_at;
-- The local auto-RLS trigger enables RLS on new public tables; this fixture is
-- read-only test data with no policy, so disable it explicitly.
alter table public.qa_params disable row level security;
grant select on public.qa_params to mde_business_login;

create or replace function public.qa_actor_token(p_sub uuid, p_exp timestamp with time zone)
returns text
language sql
stable
security definer
as $$
with p as (
  select json_build_object(
    'sub', p_sub,
    'aud', 'mde-mastra',
    'iss', 'mde-profile',
    'iat', floor(extract(epoch from clock_timestamp()))::bigint,
    'exp', floor(extract(epoch from p_exp))::bigint
  )::text as payload
), e as (
  select encode(convert_to(payload, 'UTF8'), 'hex') as encoded from p
)
select encoded || '.' ||
       encode(extensions.hmac(
         convert_to(encoded, 'UTF8'),
         convert_to('qa-actor-token-secret-0123456789abcdef', 'UTF8'),
         'sha256'), 'hex')
from e;
$$;

grant execute on function public.qa_actor_token(uuid, timestamp with time zone) to mde_business_login;

create or replace function public.qa_actor_token_at(p_sub uuid, p_iat timestamp with time zone, p_exp timestamp with time zone)
returns text
language sql
stable
security definer
as $$
with p as (
  select json_build_object(
    'sub', p_sub,
    'aud', 'mde-mastra',
    'iss', 'mde-profile',
    'iat', floor(extract(epoch from p_iat))::bigint,
    'exp', floor(extract(epoch from p_exp))::bigint
  )::text as payload
), e as (
  select encode(convert_to(payload, 'UTF8'), 'hex') as encoded from p
)
select encoded || '.' ||
       encode(extensions.hmac(
         convert_to(encoded, 'UTF8'),
         convert_to('qa-actor-token-secret-0123456789abcdef', 'UTF8'),
         'sha256'), 'hex')
from e;
$$;

select public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds') as a_token,
       public.qa_actor_token('22222222-2222-4222-8222-222222222222', clock_timestamp() + interval '60 seconds') as b_token,
       public.qa_actor_token_at('11111111-1111-4111-8111-111111111111',
                                clock_timestamp() - interval '20 seconds',
                                clock_timestamp() - interval '10 seconds') as expired_token,
       public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds') || 'x' as forged_token,
       public.qa_actor_token_at('11111111-1111-4111-8111-111111111111',
                                clock_timestamp() + interval '1 hour',
                                clock_timestamp() + interval '1 hour 30 seconds') as future_iat_token
\gset

do $$ begin
  if (select count(*) from public.leads) <> 0 then raise exception 'expected empty leads'; end if;
  if (select count(*) from public.idempotency_keys) <> 0 then raise exception 'expected empty receipts'; end if;
end $$;

set session authorization mde_business_login;
create temp table qa_receipt (receipt jsonb);
create temp table qa_tokens (id text primary key, token text not null);
insert into qa_tokens values
  ('a', :'a_token'),
  ('b', :'b_token'),
  ('expired', :'expired_token'),
  ('forged', :'forged_token'),
  ('future_iat', :'future_iat_token'),
  ('truncated', left(:'a_token', length(:'a_token') - 1)),
  ('oversized', repeat('a', 5000)),
  ('tampered', 'b' || substr(:'a_token', 2)),
  ('bad_signature', split_part(:'a_token', '.', 1) || '.' ||
     translate(split_part(:'a_token', '.', 2), '0123456789abcdef', '123456789abcdef0')),
  ('invalid_hex', 'zz.zz');

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing('', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'No token', 'rv:no-token');
  exception when sqlstate '28000' then v_failed := true; end;
  if not v_failed then raise exception 'missing token accepted'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      (select token from qa_tokens where id = 'expired'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'Expired token', 'rv:expired-token');
  exception when sqlstate '28000' then v_failed := true; end;
  if not v_failed then raise exception 'expired token accepted'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      (select token from qa_tokens where id = 'forged'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'Forged token', 'rv:forged-token');
  exception when sqlstate '28000' then v_failed := true; end;
  if not v_failed then raise exception 'forged token accepted'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      (select token from qa_tokens where id = 'future_iat'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'Future iat', 'rv:future-iat');
  exception when sqlstate '28000' then v_failed := true; end;
  if not v_failed then raise exception 'future-issued token accepted'; end if;
end $$;

do $$
declare
  r record;
  v_failed boolean;
begin
  for r in
    select id, token from qa_tokens
    where id in ('truncated', 'oversized', 'tampered', 'bad_signature', 'invalid_hex')
  loop
    v_failed := false;
    begin
      perform mde_private.request_viewing(
        r.token, 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
        (select future_at from public.qa_params), 'Malformed token', 'rv:malformed-' || r.id);
    exception when sqlstate '28000' then v_failed := true;
    end;
    if not v_failed then raise exception 'malformed token accepted: %', r.id; end if;
  end loop;
end $$;

insert into qa_receipt
select mde_private.request_viewing(
  public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
  (select future_at from public.qa_params), '  Balcony please  ', 'rv:probe-1');

do $$ begin
  if ((select receipt from qa_receipt) ->> 'status') <> 'requested' then
    raise exception 'unexpected status %', (select receipt from qa_receipt);
  end if;
  if ((select receipt from qa_receipt) ->> 'idempotent_replay') <> 'false' then
    raise exception 'first call replayed';
  end if;
end $$;

set session authorization mde_business_login;
do $$
begin
  if (select count(*) from mde_private.list_my_viewings(
        public.qa_actor_token('22222222-2222-4222-8222-222222222222', clock_timestamp() + interval '55 seconds'), 20)) <> 0 then
    raise exception 'customer B can read customer A history';
  end if;
  if (select count(*) from mde_private.list_my_viewings(
        public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'), 20)) <> 1 then
    raise exception 'customer A history is not scoped to one row';
  end if;
end $$;

do $$
declare v_replay jsonb;
begin
  v_replay := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    (select future_at from public.qa_params), 'Balcony please', 'rv:probe-1');
  if (v_replay ->> 'idempotent_replay') <> 'true' then raise exception 'replay not detected'; end if;
  if (v_replay ->> 'lead_id') <> ((select receipt from qa_receipt) ->> 'lead_id') then
    raise exception 'replay returned a different lead';
  end if;
  if (v_replay ->> 'showing_id') <> ((select receipt from qa_receipt) ->> 'showing_id') then
    raise exception 'replay returned a different showing';
  end if;
  if (v_replay ->> 'apartment_id') <> ((select receipt from qa_receipt) ->> 'apartment_id') then
    raise exception 'replay returned a different apartment';
  end if;
  if (v_replay ->> 'scheduled_at') <> ((select receipt from qa_receipt) ->> 'scheduled_at') then
    raise exception 'replay returned a different scheduled time';
  end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params) + interval '1 hour', 'Balcony please', 'rv:probe-1');
  exception when sqlstate 'P0001' then v_failed := true; end;
  if not v_failed then raise exception 'changed instant accepted'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'Different notes', 'rv:probe-1');
  exception when sqlstate 'P0001' then v_failed := true; end;
  if not v_failed then raise exception 'changed notes accepted'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
      '99999999-9999-4999-8999-999999999999'::uuid,
      (select future_at from public.qa_params), 'Missing apartment', 'rv:probe-1');
  exception when sqlstate 'P0001' then v_failed := true; end;
  if not v_failed then raise exception 'missing apartment bypassed key conflict'; end if;
end $$;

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
  begin execute 'set local role mde_business_reader';
  exception when insufficient_privilege then v_failed := true; end;
  if not v_failed then raise exception 'login can SET the private reader'; end if;
end $$;

do $$
declare v_failed boolean := false;
begin
  begin execute 'set local role mde_business_writer';
  exception when insufficient_privilege then v_failed := true; end;
  if not v_failed then raise exception 'login can SET the writer'; end if;
end $$;

set role mde_rental_reader;
do $$ begin
  if (select count(*) from public.apartments) <> 2 then raise exception 'rental reader cannot read inventory'; end if;
end $$;
reset role;
reset session authorization;

do $$ begin
  if (select count(*) from public.leads) <> 1 then raise exception 'expected one lead'; end if;
  if (select count(*) from public.showings) <> 1 then raise exception 'expected one showing'; end if;
  if (select count(*) from public.idempotency_keys) <> 1 then raise exception 'expected one receipt'; end if;
  if (select renter_notes from public.showings) <> 'Balcony please' then
    raise exception 'notes were not normalized';
  end if;
end $$;

insert into public.idempotency_keys(actor_id, operation, key, request_hash, response, completed_at)
select '11111111-1111-4111-8111-111111111111', 'request_viewing', 'rv:expired-1',
  encode(sha256(convert_to(
    'v1|request_viewing|dddddddd-dddd-4ddd-8ddd-dddddddddddd|' ||
    to_char(past_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|Expired retry',
    'UTF8')), 'hex'),
  jsonb_build_object(
    'lead_id', '12121212-1212-4212-8212-121212121212',
    'showing_id', '13131313-1313-4313-8313-131313131313',
    'apartment_id', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'scheduled_at', past_at, 'status', 'requested'),
  clock_timestamp()
from public.qa_params p;

set session authorization mde_business_login;
do $$
declare v_replay jsonb;
begin
  v_replay := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    (select past_at from public.qa_params),
    'Expired retry', 'rv:expired-1');
  if (v_replay ->> 'idempotent_replay') <> 'true' then
    raise exception 'expired receipt was not replayed';
  end if;
  if (v_replay ->> 'lead_id') <> '12121212-1212-4212-8212-121212121212' then
    raise exception 'expired replay returned a different receipt';
  end if;
end $$;

-- A listing whose owner has no live broker/owner role is refused.
reset session authorization;
select set_config('mde.role_maintenance', 'on', false);
update public.user_roles set revoked_at = clock_timestamp()
where user_id = '33333333-3333-4333-8333-333333333333' and role = 'owner';
select set_config('mde.role_maintenance', 'off', false);
set session authorization mde_business_login;
do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'No role', 'rv:no-role-1');
  exception when sqlstate 'MDE05' then v_failed := true; end;
  if not v_failed then raise exception 'roleless owner accepted the request'; end if;
end $$;
reset session authorization;
select set_config('mde.role_maintenance', 'on', false);
update public.user_roles set revoked_at = null
where user_id = '33333333-3333-4333-8333-333333333333' and role = 'owner';
select set_config('mde.role_maintenance', 'off', false);

-- An expired owner role is refused just like a revoked one.
select set_config('mde.role_maintenance', 'on', false);
update public.user_roles
set granted_at = clock_timestamp() - interval '1 hour',
    expires_at = clock_timestamp() - interval '1 minute'
where user_id = '33333333-3333-4333-8333-333333333333' and role = 'owner';
select set_config('mde.role_maintenance', 'off', false);
set session authorization mde_business_login;
do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'Expired role', 'rv:expired-role-1');
  exception when sqlstate 'MDE05' then v_failed := true; end;
  if not v_failed then raise exception 'expired owner accepted the request'; end if;
end $$;
reset session authorization;
select set_config('mde.role_maintenance', 'on', false);
update public.user_roles set expires_at = null
where user_id = '33333333-3333-4333-8333-333333333333' and role = 'owner';
select set_config('mde.role_maintenance', 'off', false);

-- A missing signing key is an operational fault, not a forged token.
delete from mde_private.actor_token_keys;
set session authorization mde_business_login;
do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'No key', 'rv:no-key');
  exception when sqlstate 'MDE06' then v_failed := true; end;
  if not v_failed then raise exception 'missing key was reported as a forged token'; end if;
end $$;
reset session authorization;
insert into mde_private.actor_token_keys(id, secret)
values ('primary', 'qa-actor-token-secret-0123456789abcdef');

do $$ begin
  if (select count(*) from public.leads) <> 1 then raise exception 'expired replay created a lead'; end if;
  if (select count(*) from public.idempotency_keys) <> 2 then raise exception 'expected two receipts'; end if;
end $$;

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
select id, apartment_id, clock_timestamp() + interval '3 days', 'requested'
from public.leads where idempotency_key = 'agency-1';

do $$
declare v_failed boolean := false;
begin
  insert into public.idempotency_keys(actor_id, operation, key, request_hash)
  values ('11111111-1111-4111-8111-111111111111', 'request_viewing', 'bad-1', repeat('b', 64));
  begin
    insert into public.leads(user_id, apartment_id, landlord_id, assigned_agent_id, partner_id,
                             assigned_partner_id, assigned_member_profile_id, status,
                             request_operation, idempotency_key)
    values ('11111111-1111-4111-8111-111111111111', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333',
            'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'abababab-abab-4bab-8bab-abababababab',
            '55555555-5555-4555-8555-555555555555', 'new',
            'request_viewing', 'bad-1');
  exception when integrity_constraint_violation then v_failed := true; end;
  if not v_failed then raise exception 'unrelated partner assignment accepted'; end if;
  delete from public.idempotency_keys where key = 'bad-1';
end $$;

do $$
declare v_failed boolean := false;
begin
  begin
    update public.leads
    set assigned_partner_id = 'abababab-abab-4bab-8bab-abababababab',
        assigned_member_profile_id = '55555555-5555-4555-8555-555555555555'
    where idempotency_key = 'agency-1';
  exception when integrity_constraint_violation then v_failed := true; end;
  if not v_failed then raise exception 'changed assignment accepted'; end if;
end $$;

create role mde_broker_probe login noinherit;
grant mde_business_reader to mde_broker_probe with inherit false, set true;

set session authorization mde_broker_probe;

select set_config('mde.business_actor_id', '33333333-3333-4333-8333-333333333333', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 2 then
    raise exception 'owner-broker expected two assigned leads, got %', (select count(*) from public.leads);
  end if;
end $$;
reset role;

select set_config('mde.business_actor_id', '55555555-5555-4555-8555-555555555555', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 0 then raise exception 'outsider saw leads'; end if;
end $$;
reset role;

select set_config('mde.business_actor_id', '44444444-4444-4444-8444-444444444444', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 1 then
    raise exception 'agency member expected one lead';
  end if;
end $$;
reset role;
reset session authorization;

update public.partner_members set revoked_at = clock_timestamp()
where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  and profile_id = '44444444-4444-4444-8444-444444444444';

set session authorization mde_broker_probe;
select set_config('mde.business_actor_id', '44444444-4444-4444-8444-444444444444', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 0 then raise exception 'revoked member still sees leads'; end if;
  if (select count(*) from public.partners) <> 0 then raise exception 'revoked member still sees the partner'; end if;
end $$;
reset role;
reset session authorization;

update public.partner_members set revoked_at = null
where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  and profile_id = '44444444-4444-4444-8444-444444444444';

set session authorization mde_broker_probe;
select set_config('mde.business_actor_id', '44444444-4444-4444-8444-444444444444', false);
set role mde_business_reader;
do $$ begin
  if (select count(*) from public.leads) <> 1 then raise exception 'restored member lost access'; end if;
end $$;
reset role;
reset session authorization;

update public.partner_members set revoked_at = clock_timestamp()
where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  and profile_id = '44444444-4444-4444-8444-444444444444';

do $$
declare v_failed boolean := false;
begin
  begin
    delete from public.partner_members
    where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      and profile_id = '44444444-4444-4444-8444-444444444444';
  exception when foreign_key_violation then v_failed := true; end;
  if not v_failed then raise exception 'member delete with assignment was allowed'; end if;
end $$;

update public.leads
set assigned_partner_id = null, assigned_member_profile_id = null
where idempotency_key = 'agency-1';

delete from public.partner_members
where partner_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  and profile_id = '44444444-4444-4444-8444-444444444444';

create or replace function public.qa_fail_showing()
returns trigger language plpgsql as $$
begin
  raise exception 'qa rollback' using errcode = 'P0001';
end $$;

create trigger qa_fail_showing before insert on public.showings
for each row execute function public.qa_fail_showing();

set session authorization mde_business_login;
do $$
declare v_failed boolean := false;
begin
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'Rollback probe', 'rv:rollback-1');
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
end $$;

-- The same key succeeds after the failed transaction has rolled back.
set session authorization mde_business_login;
do $$
declare v_receipt jsonb;
begin
  v_receipt := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    (select future_at from public.qa_params), 'Rollback probe', 'rv:rollback-1');
  if (v_receipt ->> 'idempotent_replay') <> 'false' then
    raise exception 'rollback retry did not write';
  end if;
end $$;
reset session authorization;

do $$ begin
  if (select count(*) from public.leads where idempotency_key = 'rv:rollback-1') <> 1 then
    raise exception 'rollback retry did not create exactly one lead';
  end if;
  if (select count(*) from public.showings s join public.leads l on l.id = s.lead_id
      where l.idempotency_key = 'rv:rollback-1') <> 1 then
    raise exception 'rollback retry did not create exactly one showing';
  end if;
end $$;

delete from public.showings where lead_id in (select id from public.leads where idempotency_key = 'rv:rollback-1');
delete from public.leads where idempotency_key = 'rv:rollback-1';
delete from public.idempotency_keys where key = 'rv:rollback-1';

-- The same request key is independent per customer.
set session authorization mde_business_login;
do $$
declare v_a jsonb;
declare v_b jsonb;
begin
  v_a := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,
    (select future_at from public.qa_params), 'Shared key', 'rv:shared-key');
  v_b := mde_private.request_viewing(
    public.qa_actor_token('22222222-2222-4222-8222-222222222222', clock_timestamp() + interval '55 seconds'),
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,
    (select future_at from public.qa_params), 'Shared key', 'rv:shared-key');
  if (v_a ->> 'idempotent_replay') <> 'false' or (v_b ->> 'idempotent_replay') <> 'false' then
    raise exception 'one customer shared key replayed';
  end if;
  if (v_a ->> 'lead_id') = (v_b ->> 'lead_id') then
    raise exception 'different customers shared one lead';
  end if;
end $$;
reset session authorization;

delete from public.showings where lead_id in (select id from public.leads where idempotency_key = 'rv:shared-key');
delete from public.leads where idempotency_key = 'rv:shared-key';
delete from public.idempotency_keys where key = 'rv:shared-key';

-- The same instant under different session offsets replays the same receipt.
set session authorization mde_business_login;
do $$
declare
  v_utc jsonb;
  v_bogota jsonb;
begin
  perform set_config('TimeZone', 'UTC', true);
  v_utc := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    (select future_at from public.qa_params), 'Offset probe', 'rv:offset-1');
  perform set_config('TimeZone', 'America/Bogota', true);
  v_bogota := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    (select future_at from public.qa_params), 'Offset probe', 'rv:offset-1');
  if (v_bogota ->> 'idempotent_replay') <> 'true'
     or (v_bogota ->> 'lead_id') <> (v_utc ->> 'lead_id') then
    raise exception 'offset-equivalent instant did not replay';
  end if;
  perform set_config('TimeZone', 'UTC', true);

  -- Two distinct keys for one customer create two independent transactions.
  v_utc := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    (select future_at from public.qa_params), 'Distinct probe', 'rv:distinct-1');
  v_bogota := mde_private.request_viewing(
    public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
    (select future_at from public.qa_params), 'Distinct probe', 'rv:distinct-2');
  if (v_utc ->> 'lead_id') = (v_bogota ->> 'lead_id') then
    raise exception 'distinct keys shared one lead';
  end if;

  -- Invalid key, past time, oversized notes and a missing apartment are rejected.
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), 'Invalid', '   ');
    raise exception 'blank key accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      clock_timestamp() - interval '1 hour', 'Invalid', 'rv:invalid-time');
    raise exception 'past time accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
      (select future_at from public.qa_params), repeat('x', 2001), 'rv:invalid-notes');
    raise exception 'oversized notes accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform mde_private.request_viewing(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '60 seconds'),
      '99999999-9999-4999-8999-999999999999'::uuid,
      (select future_at from public.qa_params), 'Invalid', 'rv:invalid-apartment');
    raise exception 'missing apartment accepted';
  exception when sqlstate 'P0002' then null; end;
end $$;
reset session authorization;

delete from public.showings where lead_id in (select id from public.leads where idempotency_key in ('rv:offset-1', 'rv:distinct-1', 'rv:distinct-2'));
delete from public.leads where idempotency_key in ('rv:offset-1', 'rv:distinct-1', 'rv:distinct-2');
delete from public.idempotency_keys where key in ('rv:offset-1', 'rv:distinct-1', 'rv:distinct-2');

do $$
declare v_failed boolean := false;
begin
  begin
    perform * from mde_private.list_my_viewings(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'), 1,
      'infinity'::timestamp with time zone,
      '11111111-1111-4111-8111-111111111111');
  exception when sqlstate '22023' then v_failed := true; end;
  if not v_failed then raise exception 'infinite cursor accepted'; end if;
end $$;

update public.leads set created_at = (select min(created_at) from public.leads where user_id = '11111111-1111-4111-8111-111111111111')
where user_id = '11111111-1111-4111-8111-111111111111';

set session authorization mde_business_login;
create temp table qa_page1 as
select * from mde_private.list_my_viewings(
  public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
  1);
do $$ begin
  if (select count(*) from qa_page1) <> 1 then raise exception 'page one expected one row'; end if;
end $$;

create temp table qa_page2 as
select * from mde_private.list_my_viewings(
  public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
  1,
  (select requested_at from qa_page1),
  (select viewing_id from qa_page1));
do $$ begin
  if (select count(*) from qa_page2) <> 1 then raise exception 'page two expected one row'; end if;
  if (select viewing_id from qa_page1) = (select viewing_id from qa_page2) then
    raise exception 'pagination repeated a row';
  end if;
end $$;

do $$ begin
  if exists (
    select 1 from mde_private.list_my_viewings(
      public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'),
      1, (select requested_at from qa_page2), (select viewing_id from qa_page2))
  ) then
    raise exception 'pagination returned a third row';
  end if;
end $$;
reset session authorization;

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
