-- Run against the isolated seeded database. All role changes roll back.
begin;
-- New role has no provisioned members except the migration owner granted by
-- managed PostgreSQL role creation. These statements simulate trusted code.
set local role mde_business_reader;
do $$ begin
  if (select count(id) from public.leads) <> 0 then raise exception 'Actorless lead access'; end if;
  if (select count(id) from public.showings) <> 0 then raise exception 'Actorless showing access'; end if;
  if (select count(id) from public.profiles) <> 0 then raise exception 'Actorless profile access'; end if;
end $$;
select set_config('mde.business_actor_id','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  if (select array_agg(id) from public.leads) is distinct from array['60000000-0000-4000-8000-000000000001'::uuid]
    or (select array_agg(id) from public.showings) is distinct from array['70000000-0000-4000-8000-000000000001'::uuid]
    or (select array_agg(id) from public.profiles) is distinct from array['10000000-0000-4000-8000-000000000001'::uuid]
    or (select count(key) from public.idempotency_keys) <> 1 then raise exception 'Customer A isolation failed'; end if;
  begin perform email from public.profiles; raise exception 'Private profile column leaked';
  exception when insufficient_privilege then null; end;
  begin perform host_notes from public.showings; raise exception 'Private notes leaked';
  exception when insufficient_privilege then null; end;
  begin update public.leads set status='converted'; raise exception 'Read capability can write';
  exception when insufficient_privilege then null; end;
  begin perform id from mde_private.user_role_events; raise exception 'Audit leaked';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('mde.business_actor_id','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  if (select array_agg(id) from public.leads) is distinct from array['60000000-0000-4000-8000-000000000002'::uuid]
    or (select array_agg(id) from public.showings) is distinct from array['70000000-0000-4000-8000-000000000002'::uuid]
    or (select count(key) from public.idempotency_keys) <> 1 then raise exception 'Customer B isolation failed'; end if;
end $$;
select set_config('mde.business_actor_id','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  if (select array_agg(id) from public.leads) is distinct from array['60000000-0000-4000-8000-000000000001'::uuid]
    or (select array_agg(id) from public.partners) is distinct from array['50000000-0000-4000-8000-000000000001'::uuid]
    or (select count(key) from public.idempotency_keys) <> 0
    or (select count(partner_id) from public.partner_members) <> 1 then raise exception 'Broker A isolation failed'; end if;
end $$;
select set_config('mde.business_actor_id','10000000-0000-4000-8000-000000000004',true);
do $$ begin
  if (select array_agg(id) from public.leads) is distinct from array['60000000-0000-4000-8000-000000000002'::uuid]
    or (select array_agg(id) from public.partners) is distinct from array['50000000-0000-4000-8000-000000000002'::uuid]
    or (select array_agg(id) from public.showings) is distinct from array['70000000-0000-4000-8000-000000000002'::uuid] then raise exception 'Broker B isolation failed'; end if;
end $$;
reset role;
select set_config('mde.role_maintenance','on',true);
update public.user_roles set revoked_at=clock_timestamp() where user_id='10000000-0000-4000-8000-000000000004' and role='broker';
select set_config('mde.role_maintenance','off',true);
set local role mde_business_reader;
do $$ begin
  if (select count(id) from public.leads) <> 0 or (select count(id) from public.showings) <> 0 then raise exception 'Revoked broker access'; end if;
end $$;
reset role;
-- A caller can set arbitrary GUCs, but cannot assume the server capability.
set local role authenticated;
select set_config('mde.business_actor_id','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  if pg_has_role(current_user,'mde_business_reader','MEMBER') then raise exception 'Client can assume business role'; end if;
  begin perform id from public.leads; raise exception 'Forged context accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role mde_rental_reader;
do $$ begin
  if (select count(*) from mde_private.search_rentals('qa-laureles',3000000,'COP',2,true,20)) <> 2 then raise exception 'Fixture search failed'; end if;
  begin perform id from public.leads; raise exception 'Catalog reader can see leads';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
-- Seed reruns preserve exact counts and do not create grant receipts twice.
do $$ begin
  if (select count(*) from public.profiles)<>4 or (select count(*) from public.apartments)<>6
    or (select count(*) from public.leads)<>2 or (select count(*) from public.showings)<>2
    or (select count(*) from mde_private.user_role_events)<>4 then raise exception 'Fixture duplication'; end if;
end $$;
