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
  updated_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_granted_by on public.user_roles(granted_by);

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
  updated_at timestamptz not null default now(),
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
  updated_at timestamptz not null default now(),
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
  updated_at timestamptz not null default now(),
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
  updated_at timestamptz not null default now(),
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
