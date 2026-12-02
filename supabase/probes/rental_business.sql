-- Schema-only transaction proof, using synthetic rows and the migration owner.
-- No runtime write capability, real customer data or hosted fixtures.
begin;
do $$
declare
  customer_a uuid := gen_random_uuid();
  customer_b uuid := gen_random_uuid();
  broker_a uuid := gen_random_uuid();
  broker_b uuid := gen_random_uuid();
  landlord_a uuid := gen_random_uuid();
  landlord_b uuid := gen_random_uuid();
  apartment_a uuid := gen_random_uuid();
  apartment_b uuid := gen_random_uuid();
  neighborhood uuid := gen_random_uuid();
  partner_a uuid := gen_random_uuid();
  partner_b uuid := gen_random_uuid();
  lead_a uuid := gen_random_uuid();
  showing_a uuid := gen_random_uuid();
  v_hash text := repeat('a',64);
begin
  insert into public.profiles(id,identity_issuer,identity_subject,email) values
    (customer_a,'qa-business','customer-a','a@example.invalid'),
    (customer_b,'qa-business','customer-b','b@example.invalid'),
    (broker_a,'qa-business','broker-a','broker-a@example.invalid'),
    (broker_b,'qa-business','broker-b','broker-b@example.invalid');
  begin
    insert into public.user_roles(user_id,role) values (customer_a,'super_admin');
    raise exception 'Actorless privileged grant accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('mde.role_maintenance','on',true);
  insert into public.user_roles(user_id,role) values (customer_a,'user');
  perform set_config('mde.role_maintenance','off',true);
  perform set_config('mde.role_actor_id',broker_b::text,true);
  insert into public.user_roles(user_id,role,granted_by) values (broker_a,'broker',broker_b);
  begin
    insert into public.user_roles(user_id,role) values (broker_a,'broker');
    raise exception 'Duplicate role accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.user_roles(user_id,role) values (customer_a,'unrecognized');
    raise exception 'Unknown role accepted';
  exception when check_violation then null; end;
  update public.user_roles set revoked_at=clock_timestamp() where user_id=broker_a and role='broker';
  if not exists(select 1 from public.user_roles where user_id=broker_a and role='broker' and revoked_at is not null) then
    raise exception 'Revoked role not persisted';
  end if;
  update public.user_roles set revoked_at=null where user_id=broker_a and role='broker';
  if not exists(select 1 from public.user_roles where user_id=broker_a and role='broker' and revoked_at is null) then
    raise exception 'Restored role not persisted';
  end if;

  if (select array_agg(e.action order by e.id) from mde_private.user_role_events e
      join public.user_roles r on r.id=e.user_role_id where r.user_id=broker_a)
    is distinct from array['grant','revoke','restore']::text[] then
    raise exception 'Role audit history lost';
  end if;
  if (select count(*) from mde_private.user_role_events e join public.user_roles r on r.id=e.user_role_id
      where r.user_id=broker_a and e.actor_id=broker_b and not e.maintenance and e.runtime_login=session_user) <> 3 then
    raise exception 'Role audit actor attribution failed';
  end if;
  if not exists(select 1 from mde_private.user_role_events e join public.user_roles r on r.id=e.user_role_id
      where r.user_id=broker_a and e.action='restore' and e.previous_state->>'revoked_at' is not null) then
    raise exception 'Original revocation lost';
  end if;
  perform set_config('mde.role_actor_id','',true);
  begin
    update public.user_roles set revoked_at=clock_timestamp() where user_id=broker_a;
    raise exception 'Actorless revoke accepted';
  exception when insufficient_privilege then null; end;
  if not exists(select 1 from public.user_roles where user_id=broker_a and revoked_at is null) then
    raise exception 'Denied revoke changed persisted role';
  end if;
  perform set_config('mde.role_maintenance','on',true);
  update public.user_roles set expires_at=clock_timestamp()+interval '1 day' where user_id=broker_a;
  perform set_config('mde.role_maintenance','off',true);
  if not exists(select 1 from mde_private.user_role_events e join public.user_roles r on r.id=e.user_role_id
      where r.user_id=broker_a and e.action='change' and e.actor_id is null and e.maintenance and e.runtime_login=session_user) then
    raise exception 'Stale operator attribution';
  end if;
  begin update mde_private.user_role_events set action='change'; raise exception 'Audit mutation accepted';
  exception when insufficient_privilege then null; end;
  begin delete from mde_private.user_role_events; raise exception 'Audit deletion accepted';
  exception when insufficient_privilege then null; end;
  begin truncate mde_private.user_role_events; raise exception 'Audit truncate accepted';
  exception when insufficient_privilege then null; end;
  begin delete from public.user_roles where user_id=broker_a; raise exception 'Role deletion accepted';
  exception when insufficient_privilege then null; end;

  insert into public.landlord_profiles(id,user_id,kind,display_name) values
    (landlord_a,broker_a,'broker','QA Broker A'),(landlord_b,broker_b,'broker','QA Broker B');
  insert into public.partners(id,profile_id,landlord_profile_id,type,display_name) values
    (partner_a,broker_a,landlord_a,'broker','QA Agency A'),
    (partner_b,broker_b,landlord_b,'broker','QA Agency B');
  begin
    update public.partners set profile_id=broker_b where id=partner_a;
    raise exception 'Foreign landlord accepted';
  exception when foreign_key_violation then null; end;
  insert into public.partner_members(partner_id,profile_id,role) values (partner_a,broker_a,'owner'),(partner_b,broker_b,'owner');
  begin
    insert into public.partner_members(partner_id,profile_id,role) values (partner_a,broker_a,'agent');
    raise exception 'Duplicate membership accepted';
  exception when unique_violation then null; end;
  insert into public.neighborhoods(id,slug,name) values (neighborhood,'qa-business-laureles','QA Laureles');
  insert into public.apartments(id,title,neighborhood_id,landlord_id) values
    (apartment_a,'QA Apartment A',neighborhood,landlord_a),
    (apartment_b,'QA Apartment B',neighborhood,landlord_b);

  insert into public.idempotency_keys(actor_id,operation,key,request_hash) values
    (customer_a,'request_viewing','qa-key',v_hash),
    (customer_b,'request_viewing','qa-key',v_hash),
    (customer_b,'request_viewing','qa-other-actor-only',v_hash);
  -- Both independent actors may use the same client-generated key.
  if (select count(*) from public.idempotency_keys where key='qa-key') <> 2 then
    raise exception 'Actor-scoped idempotency failed';
  end if;
  begin
    insert into public.idempotency_keys(actor_id,operation,key,request_hash) values
      (customer_a,'request_viewing','qa-key',repeat('b',64));
    raise exception 'Duplicate request accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.leads(user_id,apartment_id,landlord_id,assigned_agent_id,partner_id,idempotency_key)
    values (customer_a,apartment_a,landlord_b,broker_b,partner_b,'qa-key');
    raise exception 'Wrong listing owner accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.leads(user_id,apartment_id,landlord_id,assigned_agent_id,partner_id,idempotency_key)
    values (customer_a,apartment_a,landlord_a,broker_b,partner_a,'qa-key');
    raise exception 'Wrong broker accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.leads(user_id,apartment_id,landlord_id,assigned_agent_id,partner_id,idempotency_key)
    values (customer_a,apartment_a,landlord_a,broker_a,partner_b,'qa-key');
    raise exception 'Wrong partner accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.leads(user_id,apartment_id,landlord_id,assigned_agent_id,idempotency_key)
    values (customer_a,apartment_a,landlord_a,broker_a,'qa-other-actor-only');
    raise exception 'Lead using another actor receipt accepted';
  exception when foreign_key_violation then null; end;

  -- A forced partial transaction failure must roll back the request and lead.
  begin
    insert into public.idempotency_keys(actor_id,operation,key,request_hash)
    values (customer_a,'request_viewing','qa-rollback',v_hash);
    insert into public.leads(user_id,apartment_id,landlord_id,assigned_agent_id,idempotency_key)
    values (customer_a,apartment_a,landlord_a,broker_a,'qa-rollback');
    raise exception 'Synthetic failure' using errcode='P0002';
  exception when no_data_found then null; end;
  if exists(select 1 from public.idempotency_keys where actor_id=customer_a and key='qa-rollback')
    or exists(select 1 from public.leads where user_id=customer_a and idempotency_key='qa-rollback') then
    raise exception 'Partial request survived rollback';
  end if;

  insert into public.leads(id,user_id,apartment_id,landlord_id,assigned_agent_id,partner_id,idempotency_key)
  values (lead_a,customer_a,apartment_a,landlord_a,broker_a,partner_a,'qa-key');
  begin
    insert into public.leads(user_id,apartment_id,landlord_id,assigned_agent_id,idempotency_key)
    values (customer_a,apartment_a,landlord_a,broker_a,'qa-key');
    raise exception 'Duplicate lead accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.showings(lead_id,apartment_id,scheduled_at) values (lead_a,apartment_b,now()+interval '1 day');
    raise exception 'Showing for wrong apartment accepted';
  exception when foreign_key_violation then null; end;
  insert into public.showings(id,lead_id,apartment_id,scheduled_at)
  values (showing_a,lead_a,apartment_a,now()+interval '1 day');
  begin
    insert into public.showings(lead_id,apartment_id,scheduled_at) values (lead_a,apartment_a,now()+interval '1 day');
    raise exception 'Duplicate showing accepted';
  exception when unique_violation then null; end;
  update public.idempotency_keys
    set response=jsonb_build_object('lead_id',lead_a,'showing_id',showing_a), completed_at=clock_timestamp()
    where actor_id=customer_a and operation='request_viewing' and key='qa-key';
  if (select count(*) from public.leads where user_id=customer_a and assigned_agent_id=broker_a) <> 1
    or (select count(*) from public.showings where lead_id=lead_a and status='requested') <> 1
    or (select response->>'showing_id' from public.idempotency_keys where actor_id=customer_a and key='qa-key') is distinct from showing_a::text then
    raise exception 'Lead/showing/receipt linkage failed';
  end if;
  if (select response from public.idempotency_keys where actor_id=customer_b and key='qa-key') is not null then
    raise exception 'Other actor receipt changed';
  end if;
end $$;

-- Every requested public table must exist and have RLS; the private business
-- tables must not be reachable via API or either existing runtime capability.
do $$
declare t text; r text; relation regclass;
begin
  foreach t in array array['profiles','user_roles','neighborhoods','landlord_profiles','apartments','rental_listing_images','rental_listing_sources','partners','partner_members','leads','showings','idempotency_keys'] loop
    relation := to_regclass('public.' || t);
    if relation is null or not exists(select 1 from pg_class where oid=relation and relrowsecurity) then
      raise exception 'Missing table or RLS: %',t;
    end if;
  end loop;
  foreach t in array array['neighborhoods','apartments','landlord_profiles','user_roles','partners','partner_members','leads','showings'] loop
    if not exists (select 1 from pg_constraint c where c.conrelid=to_regclass('public.' || t)
      and c.contype='c' and c.convalidated and pg_get_expr(c.conbin,c.conrelid)='isfinite(updated_at)') then
      raise exception 'Missing finite update timestamp constraint: %',t;
    end if;
  end loop;
  foreach t in array array['user_roles','partners','partner_members','leads','showings','idempotency_keys'] loop
    relation := to_regclass('public.' || t);
    foreach r in array array['anon','authenticated','service_role','mde_profile_runtime','mde_profile_writer','mde_rental_reader'] loop
      if has_table_privilege(r,relation,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
        or has_any_column_privilege(r,relation,'SELECT, INSERT, UPDATE, REFERENCES') then
        raise exception 'Unexpected access to % for %',t,r;
      end if;
    end loop;
  end loop;
end $$;
set local role authenticated;
do $$ begin
  begin
    insert into public.user_roles(user_id,role) values (gen_random_uuid(),'super_admin');
    raise exception 'Self-elevation accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform id from public.leads;
    raise exception 'Unmapped customer can read leads';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
