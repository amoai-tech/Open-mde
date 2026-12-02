-- SAN-1761: independent location reference data; draft until dependency review.
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table public.neighborhoods (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (btrim(name) <> ''),
  city text not null default 'Medellín' check (btrim(city) <> ''),
  safety_score numeric(4,1),
  walkability_score numeric(4,1),
  nomad_score numeric(4,1),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now() check (isfinite(updated_at)),
  constraint neighborhoods_scores_range check (
    (safety_score is null or safety_score between 0 and 10)
    and (walkability_score is null or walkability_score between 0 and 10)
    and (nomad_score is null or nomad_score between 0 and 10)
  )
);
create index idx_neighborhoods_city on public.neighborhoods (city);
create index idx_neighborhoods_name on public.neighborhoods (name);
alter table public.neighborhoods enable row level security;
revoke all on public.neighborhoods from public, anon, authenticated, service_role;
-- Only factual location fields are public. Arbitrary metadata and unvalidated
-- scoring fields remain private. No user write grants before actor integration.
grant select (id, slug, name, city) on public.neighborhoods to anon, authenticated;
create policy neighborhoods_discovery on public.neighborhoods
  for select to anon, authenticated using (true);

create function public.mde_neighborhood_updated_at()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not isfinite(old.updated_at) then
    raise exception 'Invalid previous update timestamp' using errcode = '22023';
  end if;
  new.updated_at := greatest(old.updated_at + interval '1 microsecond', pg_catalog.clock_timestamp());
  return new;
end;
$$;
revoke all on function public.mde_neighborhood_updated_at() from public, anon, authenticated, service_role;
create trigger neighborhoods_updated_at before update on public.neighborhoods
  for each row execute function public.mde_neighborhood_updated_at();
