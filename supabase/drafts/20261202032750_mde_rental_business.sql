-- SAN-1761: six remaining essential business tables. Schema only.
-- Canonical actor mapping comes from PR #13; no runtime grants or commercial gates.
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  -- Legacy user means customer. Broker/owner/organizer are explicit business roles.
  role text not null check (role in ('user','moderator','admin','super_admin','broker','owner','organizer')),
  granted_by uuid references public.profiles(id) on delete restrict,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  check (expires_at is null or expires_at > granted_at),
  check (revoked_at is null or revoked_at >= granted_at),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at)),
  unique (user_id, role)
);
create index user_roles_granted_by on public.user_roles(granted_by);

-- Private append-only audit. No client/runtime grant. Privileged role changes
-- must set a transaction-local verified operator (mde.role_actor_id) in trusted
-- server code. Do not carry an actor column over from an earlier write.
-- Actorless maintenance requires explicit transaction-local opt-in by postgres.
-- Record maintenance separately from operator actions; never use postgres in runtime.
create table mde_private.user_role_events (
  id bigint generated always as identity primary key,
  user_role_id uuid not null references public.user_roles(id) on delete restrict,
  actor_id uuid references public.profiles(id) on delete restrict,
  maintenance boolean not null default false check (maintenance = (actor_id is null)),
  runtime_login name not null default session_user,
  action text not null check (action in ('grant','revoke','restore','change')),
  previous_state jsonb,
  new_state jsonb not null,
  occurred_at timestamptz not null default clock_timestamp()
);
create index user_role_events_role on mde_private.user_role_events(user_role_id,id);
create index user_role_events_actor on mde_private.user_role_events(actor_id);
alter table mde_private.user_role_events enable row level security;
revoke all on mde_private.user_role_events from public, anon, authenticated, service_role, mde_profile_runtime, mde_profile_writer, mde_rental_reader;
revoke all on sequence mde_private.user_role_events_id_seq from public, anon, authenticated, service_role, mde_profile_runtime, mde_profile_writer, mde_rental_reader;

create function mde_private.audit_user_role()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  event_action text;
  operator_id uuid := nullif(current_setting('mde.role_actor_id',true),'')::uuid;
  maintenance_mode boolean := coalesce(current_setting('mde.role_maintenance',true) = 'on',false);
begin
  if (operator_id is null and not (session_user = 'postgres' and maintenance_mode))
     or (operator_id is not null and maintenance_mode) then
    raise exception 'Verified role change actor required' using errcode='42501';
  end if;
  if tg_op = 'INSERT' then
    insert into mde_private.user_role_events(user_role_id,actor_id,maintenance,action,new_state)
    values (new.id,operator_id,maintenance_mode,'grant',to_jsonb(new));
    return new;
  end if;
  if new.id is distinct from old.id or new.user_id is distinct from old.user_id
    or new.role is distinct from old.role then
    raise exception 'Role identity cannot change' using errcode = '22023';
  end if;
  if (new.granted_by,new.granted_at,new.expires_at,new.revoked_at)
    is not distinct from (old.granted_by,old.granted_at,old.expires_at,old.revoked_at) then
    return new;
  end if;
  event_action := case when old.revoked_at is null and new.revoked_at is not null then 'revoke'
    when old.revoked_at is not null and new.revoked_at is null then 'restore'
    else 'change' end;
  insert into mde_private.user_role_events(user_role_id,actor_id,maintenance,action,previous_state,new_state)
  values (new.id,operator_id,maintenance_mode,event_action,to_jsonb(old),to_jsonb(new));
  return new;
end $$;
revoke all on function mde_private.audit_user_role() from public, anon, authenticated, service_role;
create trigger user_roles_audit after insert or update on public.user_roles
  for each row execute function mde_private.audit_user_role();

create function mde_private.prevent_role_history_removal()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception 'Role history is append-only; revoke instead of deleting a role' using errcode = '42501';
end $$;
revoke all on function mde_private.prevent_role_history_removal() from public, anon, authenticated, service_role;
create trigger user_roles_no_delete before delete on public.user_roles
  for each row execute function mde_private.prevent_role_history_removal();
create trigger user_roles_no_truncate before truncate on public.user_roles
  for each statement execute function mde_private.prevent_role_history_removal();
create trigger user_role_events_immutable before update or delete on mde_private.user_role_events
  for each row execute function mde_private.prevent_role_history_removal();
create trigger user_role_events_no_truncate before truncate on mde_private.user_role_events
  for each statement execute function mde_private.prevent_role_history_removal();

-- The direct owner of a rental is always a canonical profile through its
-- landlord record, even when that broker also represents a business.
alter table public.landlord_profiles add constraint landlord_profiles_id_user_unique unique(id,user_id);
alter table public.apartments add constraint apartments_id_landlord_unique unique(id,landlord_id);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete restrict,
  landlord_profile_id uuid unique,
  type text not null check (type in ('host','venue','broker','sponsor','agency','vendor','tour','creator','developer')),
  display_name text not null check (btrim(display_name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at)),
  foreign key (landlord_profile_id, profile_id)
    references public.landlord_profiles(id,user_id) on delete restrict,
  unique (id, landlord_profile_id)
);
create index partners_profile on public.partners(profile_id);

create table public.partner_members (
  partner_id uuid not null references public.partners(id) on delete restrict,
  profile_id uuid not null references public.profiles(id) on delete restrict,
  role text not null check (role in ('owner','manager','agent','member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at)),
  primary key (partner_id,profile_id)
);
create index partner_members_profile on public.partner_members(profile_id,partner_id);

-- Request keys are scoped to the verified customer and operation. The workflow
-- must claim and finalize this receipt in the same transaction as its writes;
-- the request hash allows it to reject a reused key with different input.
create table public.idempotency_keys (
  actor_id uuid not null references public.profiles(id) on delete restrict,
  operation text not null check (length(operation) between 1 and 100 and btrim(operation) <> ''),
  key text not null check (length(key) between 1 and 200 and btrim(key) <> ''),
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  response jsonb check (response is null or jsonb_typeof(response) = 'object'),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((response is null) = (completed_at is null)),
  check (completed_at is null or completed_at >= created_at),
  primary key (actor_id, operation, key)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  apartment_id uuid not null,
  landlord_id uuid not null,
  assigned_agent_id uuid not null,
  partner_id uuid,
  source text not null default 'ask_mde' check (btrim(source) <> ''),
  status text not null default 'new' check (status in ('new','contacted','qualified','converted','closed','cancelled')),
  request_operation text not null default 'request_viewing' check (request_operation = 'request_viewing'),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at)),
  foreign key (apartment_id,landlord_id)
    references public.apartments(id,landlord_id) on delete restrict,
  -- First rental workflow routes directly to the listing's broker/owner.
  -- Staff delegation requires a later reviewed membership-scoped workflow.
  foreign key (landlord_id,assigned_agent_id)
    references public.landlord_profiles(id,user_id) on delete restrict,
  foreign key (partner_id,landlord_id)
    references public.partners(id,landlord_profile_id) on delete restrict,
  foreign key (user_id,request_operation,idempotency_key)
    references public.idempotency_keys(actor_id,operation,key) on delete restrict,
  unique (user_id,request_operation,idempotency_key),
  unique (id,apartment_id)
);
create index leads_customer on public.leads(user_id,created_at desc);
create index leads_broker on public.leads(assigned_agent_id,created_at desc);
create index leads_apartment on public.leads(apartment_id,landlord_id);
create index leads_landlord on public.leads(landlord_id,assigned_agent_id);
create index leads_partner on public.leads(partner_id,landlord_id);

create table public.showings (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null unique,
  apartment_id uuid not null,
  scheduled_at timestamptz not null check (isfinite(scheduled_at)),
  status text not null default 'requested'
    check (status in ('requested','confirmed','completed','cancelled')),
  renter_notes text,
  host_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at)),
  foreign key (lead_id,apartment_id) references public.leads(id,apartment_id) on delete restrict
);
create index showings_apartment_time on public.showings(apartment_id,scheduled_at);

-- Fail closed until the verified native actor boundary is implemented.
-- No public/API/service-role grants, no direct SQL customer role, no business
-- approvals. The eventual trusted write capability is a separate reviewed RPC.
do $$
declare t text;
begin
  foreach t in array array['user_roles','partners','partner_members','idempotency_keys','leads','showings'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role, mde_profile_runtime, mde_profile_writer, mde_rental_reader',t);
  end loop;
  foreach t in array array['user_roles','partners','partner_members','leads','showings'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.mde_neighborhood_updated_at()',t || '_updated_at',t);
  end loop;
end $$;

-- Read-only capability for the future verified native actor adapter. This
-- NOLOGIN role is NOT a customer role, is not granted to any runtime login,
-- and must only be SET LOCAL ROLE after verified actor mapping by trusted code.
-- A custom GUC is NOT authentication. Never accept it from HTTP/tool arguments.
create role mde_business_reader nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema public, mde_private to mde_business_reader;
create function mde_private.business_actor_id()
returns uuid language sql stable security invoker set search_path = '' as $$
  select nullif(current_setting('mde.business_actor_id',true),'')::uuid
$$;
revoke all on function mde_private.business_actor_id() from public, anon, authenticated, service_role;
grant execute on function mde_private.business_actor_id() to mde_business_reader;

grant select (id,full_name) on public.profiles to mde_business_reader;
create policy profiles_business_self on public.profiles for select to mde_business_reader
  using (id = (select mde_private.business_actor_id()));
grant select (user_id,role,expires_at,revoked_at) on public.user_roles to mde_business_reader;
create policy user_roles_business_self on public.user_roles for select to mde_business_reader
  using (user_id = (select mde_private.business_actor_id()));
grant select (partner_id,profile_id,role) on public.partner_members to mde_business_reader;
create policy partner_members_business_self on public.partner_members for select to mde_business_reader
  using (profile_id = (select mde_private.business_actor_id()));
grant select (id,profile_id,display_name,type,landlord_profile_id) on public.partners to mde_business_reader;
create policy partners_business_self on public.partners for select to mde_business_reader
  using (profile_id = (select mde_private.business_actor_id()) or exists (
    select 1 from public.partner_members m where m.partner_id = partners.id
      and m.profile_id = (select mde_private.business_actor_id())));
grant select (id,user_id,apartment_id,assigned_agent_id,partner_id,status,created_at,updated_at)
  on public.leads to mde_business_reader;
create policy leads_business_self on public.leads for select to mde_business_reader
  using (user_id = (select mde_private.business_actor_id()) or (
    assigned_agent_id = (select mde_private.business_actor_id())
    and exists (select 1 from public.user_roles r where r.user_id = leads.assigned_agent_id
      and r.role in ('broker','owner') and r.revoked_at is null
      and (r.expires_at is null or r.expires_at > now()))));
grant select (id,lead_id,apartment_id,scheduled_at,status,created_at,updated_at)
  on public.showings to mde_business_reader;
create policy showings_business_self on public.showings for select to mde_business_reader
  using (exists (select 1 from public.leads l where l.id = showings.lead_id));
grant select (actor_id,operation,key,response,created_at,completed_at)
  on public.idempotency_keys to mde_business_reader;
create policy idempotency_business_self on public.idempotency_keys for select to mde_business_reader
  using (actor_id = (select mde_private.business_actor_id()));
-- Private notes, other profiles, role audit and all mutations remain ungranted.

-- Evaluate trusted identity settings once per statement, not for every row.
-- Preserve the already-reviewed identity migration and the same predicate.
alter policy profile_writer_select on public.profiles
  using (identity_issuer = (select current_setting('mde.actor_issuer',true))
     and identity_subject = (select current_setting('mde.actor_subject',true)));
alter policy profile_writer_insert on public.profiles
  with check (identity_issuer = (select current_setting('mde.actor_issuer',true))
     and identity_subject = (select current_setting('mde.actor_subject',true)));
alter policy profile_writer_update on public.profiles
  using (identity_issuer = (select current_setting('mde.actor_issuer',true))
     and identity_subject = (select current_setting('mde.actor_subject',true)))
  with check (identity_issuer = (select current_setting('mde.actor_issuer',true))
     and identity_subject = (select current_setting('mde.actor_subject',true)));
