-- Run against a disposable QA database only; no lasting test fixtures.
begin;
insert into public.neighborhoods (slug,name,metadata)
values ('qa-laureles','QA Laureles','{"internal":"synthetic"}');
do $$
declare invalid_slug text;
begin
  if (select city from public.neighborhoods where slug='qa-laureles') <> 'Medellín' then
    raise exception 'Unexpected default city';
  end if;
  if (select safety_score is not null or walkability_score is not null or nomad_score is not null from public.neighborhoods where slug='qa-laureles') then
    raise exception 'Unknown scores must remain null';
  end if;
  begin
    insert into public.neighborhoods (slug,name) values ('qa-laureles','Duplicate');
    raise exception 'Duplicate slug accepted';
  exception when unique_violation then null;
  end;
  foreach invalid_slug in array array['QA-Laureles',' qa-laureles','qa--laureles','qa-laureles '] loop
    begin
      insert into public.neighborhoods (slug,name) values (invalid_slug,'Invalid');
      raise exception 'Invalid slug accepted';
    exception when check_violation then null;
    end;
  end loop;
  begin
    insert into public.neighborhoods (slug,name,safety_score) values ('qa-invalid','Invalid',11);
    raise exception 'Invalid score accepted';
  exception when check_violation then null;
  end;
end $$;
do $$
declare previous_at timestamptz;
declare first_at timestamptz;
declare second_at timestamptz;
begin
  insert into public.neighborhoods(slug,name,updated_at)
    values ('qa-clock-ahead','QA Clock Ahead',clock_timestamp()+interval '1 day')
    returning updated_at into previous_at;
  update public.neighborhoods set name='QA First Update' where slug='qa-clock-ahead'
    returning updated_at into first_at;
  update public.neighborhoods set name='QA Second Update' where slug='qa-clock-ahead'
    returning updated_at into second_at;
  if first_at <= previous_at or second_at <= first_at then
    raise exception 'Timestamp did not advance under clock skew';
  end if;
  begin
    insert into public.neighborhoods(slug,name,updated_at) values ('qa-infinity','QA Infinity','infinity');
    raise exception 'Non-finite timestamp accepted';
  exception when check_violation then null; end;
  update public.neighborhoods set name='QA Laureles updated' where slug='qa-laureles';
  if not (select updated_at > created_at from public.neighborhoods where slug='qa-laureles') then
    raise exception 'Timestamp did not advance';
  end if;
end $$;
set local role anon;
do $$ begin
  if (select count(*) from public.neighborhoods where slug='qa-laureles') <> 1 then
    raise exception 'Public discovery failed';
  end if;
  begin
    perform metadata from public.neighborhoods;
    raise exception 'Private metadata exposed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.neighborhoods (slug,name) values ('qa-unauthorized','Unauthorized');
    raise exception 'Anonymous insert accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
do $$ begin
  if (select count(*) from public.neighborhoods where slug='qa-laureles') <> 1 then
    raise exception 'Authenticated discovery failed';
  end if;
  begin
    update public.neighborhoods set name='Unauthorized';
    raise exception 'Unauthorized update accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.neighborhoods;
    raise exception 'Unauthorized delete accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform safety_score from public.neighborhoods;
    raise exception 'Unvalidated score exposed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  if (select name from public.neighborhoods where slug='qa-laureles') <> 'QA Laureles updated' then
    raise exception 'Unauthorized mutation changed data';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.neighborhoods'::regclass) then
    raise exception 'RLS disabled';
  end if;
end $$;
rollback;
