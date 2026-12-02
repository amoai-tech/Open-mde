-- SAN-1777: selected legacy reference-data snapshot, 2026-12-02.
-- Source: zkwcbyxiwklihegjhuql/public.neighborhoods (read only).
-- All 13 source UUIDs, slugs, timestamps, scores and metadata are preserved.
-- Scores and metadata are historical, not independently verified facts.
-- No schema changes, runtime grants, auth records or commercial gates.
-- Source digest (PostgreSQL JSONB, slug order, UTC): f9126b05b352a4594c8a2d20c075aec7.
-- A conflicting existing ID/slug must stop the whole import, never overwrite it.
do $import$
declare
  snapshot constant jsonb := '[
    {"id":"6bb10d47-9fbb-470c-aac2-4396c386fd36","city":"Medellín","name":"Astorga","slug":"astorga","metadata":{"note":"Phase 1 MIS seed","region":"Medellín metro"},"created_at":"2026-05-30T11:17:23.804297+00:00","updated_at":"2026-05-30T11:17:23.804297+00:00","nomad_score":0.6,"safety_score":0.7,"walkability_score":0.7},
    {"id":"20000000-0000-4000-8000-000000000009","city":"Medellín","name":"Belén","slug":"belen","metadata":{},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":7.2,"safety_score":7.5,"walkability_score":7},
    {"id":"20000000-0000-4000-8000-000000000008","city":"Medellín","name":"Centro","slug":"centro","metadata":{"vibe":"historic budget"},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":6.5,"safety_score":6,"walkability_score":7.5},
    {"id":"20000000-0000-4000-8000-000000000001","city":"Medellín","name":"El Poblado","slug":"el-poblado","metadata":{"vibe":"upscale expat"},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":9.1,"safety_score":7.5,"walkability_score":8.2},
    {"id":"20000000-0000-4000-8000-000000000003","city":"Medellín","name":"Envigado","slug":"envigado","metadata":{"vibe":"family quiet"},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":7.5,"safety_score":8.2,"walkability_score":7},
    {"id":"20000000-0000-4000-8000-00000000000c","city":"Envigado","name":"Envigado Centro","slug":"envigado-zona-centro","metadata":{},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":7.3,"safety_score":8,"walkability_score":7.2},
    {"id":"20000000-0000-4000-8000-00000000000a","city":"Medellín","name":"La Florida","slug":"la-florida","metadata":{},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":7,"safety_score":7.6,"walkability_score":6.9},
    {"id":"20000000-0000-4000-8000-000000000002","city":"Medellín","name":"Laureles","slug":"laureles","metadata":{"vibe":"cafes trees"},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":8.4,"safety_score":8,"walkability_score":8.5},
    {"id":"20000000-0000-4000-8000-000000000005","city":"Medellín","name":"Laureles — Estadio","slug":"laureles-estadio","metadata":{},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":8,"safety_score":7.9,"walkability_score":8},
    {"id":"20000000-0000-4000-8000-00000000000b","city":"Medellín","name":"Los Colores","slug":"los-colores","metadata":{},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":7.8,"safety_score":7.4,"walkability_score":7.8},
    {"id":"20000000-0000-4000-8000-000000000006","city":"Medellín","name":"Manila","slug":"manila","metadata":{"vibe":"walkable"},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":8.6,"safety_score":8.1,"walkability_score":7.5},
    {"id":"20000000-0000-4000-8000-000000000007","city":"Medellín","name":"Provenza","slug":"provenza","metadata":{"vibe":"nightlife"},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":9,"safety_score":7.2,"walkability_score":8.8},
    {"id":"20000000-0000-4000-8000-000000000004","city":"Medellín","name":"Sabaneta","slug":"sabaneta","metadata":{"vibe":"value suburban"},"created_at":"2026-04-05T10:31:33.24206+00:00","updated_at":"2026-04-05T10:31:33.24206+00:00","nomad_score":7,"safety_score":7.8,"walkability_score":6.8}
  ]'::jsonb;
  matched integer;
begin
  -- Bound the reference-table lock so a concurrent writer cannot stall the release.
  perform set_config('lock_timeout', '10s', true);
  perform set_config('statement_timeout', '120s', true);
  lock table public.neighborhoods in share row exclusive mode;

  if exists (
    select 1
    from jsonb_populate_recordset(null::public.neighborhoods, snapshot) as src
    join public.neighborhoods as dst on dst.id = src.id or dst.slug = src.slug
    where dst is distinct from src
  ) then
    raise exception 'SAN-1777 neighborhood ID or slug conflict; reconcile before import';
  end if;

  insert into public.neighborhoods (
    id, slug, name, city, safety_score, walkability_score, nomad_score,
    metadata, created_at, updated_at
  )
  select id, slug, name, city, safety_score, walkability_score, nomad_score,
    metadata, created_at, updated_at
  from jsonb_populate_recordset(null::public.neighborhoods, snapshot)
  on conflict (id) do nothing;

  select count(*) into matched
  from jsonb_populate_recordset(null::public.neighborhoods, snapshot) as src
  join public.neighborhoods as dst on dst.id = src.id and dst is not distinct from src;
  if matched <> 13 then
    raise exception 'SAN-1777 incomplete neighborhood import';
  end if;
end
$import$;
