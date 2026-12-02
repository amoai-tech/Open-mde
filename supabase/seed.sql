-- Synthetic local development data only. Disabled in the repository config.
-- Never use db push --include-seed against a hosted project.
do $$
declare
  ca constant uuid := '10000000-0000-4000-8000-000000000001';
  cb constant uuid := '10000000-0000-4000-8000-000000000002';
  ba constant uuid := '10000000-0000-4000-8000-000000000003';
  bb constant uuid := '10000000-0000-4000-8000-000000000004';
  la constant uuid := '20000000-0000-4000-8000-000000000001';
  lb constant uuid := '20000000-0000-4000-8000-000000000002';
  na constant uuid := '30000000-0000-4000-8000-000000000001';
  nb constant uuid := '30000000-0000-4000-8000-000000000002';
  aa constant uuid := '40000000-0000-4000-8000-000000000001';
  ab constant uuid := '40000000-0000-4000-8000-000000000002';
  pa constant uuid := '50000000-0000-4000-8000-000000000001';
  pb constant uuid := '50000000-0000-4000-8000-000000000002';
  l1 constant uuid := '60000000-0000-4000-8000-000000000001';
  l2 constant uuid := '60000000-0000-4000-8000-000000000002';
  s1 constant uuid := '70000000-0000-4000-8000-000000000001';
  s2 constant uuid := '70000000-0000-4000-8000-000000000002';
begin
  if current_setting('mde.allow_development_seed',true) is distinct from 'on' then
    raise exception 'Explicit isolated development seed opt-in required';
  end if;
  -- Refuse non-QA identities instead of mixing development fixtures into imports.
  if exists(select 1 from public.profiles where identity_issuer <> 'mde-local-fixture') then
    raise exception 'Development seed requires an isolated fixture database';
  end if;
  insert into public.profiles(id,identity_issuer,identity_subject,email,full_name) values
    (ca,'mde-local-fixture','customer-a','customer-a@example.invalid','QA Customer A'),
    (cb,'mde-local-fixture','customer-b','customer-b@example.invalid','QA Customer B'),
    (ba,'mde-local-fixture','broker-a','broker-a@example.invalid','QA Broker A'),
    (bb,'mde-local-fixture','broker-b','broker-b@example.invalid','QA Broker B')
    on conflict (id) do nothing;
  perform set_config('mde.role_maintenance','on',true);
  insert into public.user_roles(user_id,role) values (ca,'user'),(cb,'user'),(ba,'broker'),(bb,'broker')
    on conflict (user_id,role) do nothing;
  perform set_config('mde.role_maintenance','off',true);
  insert into public.neighborhoods(id,slug,name) values
    (na,'qa-laureles','QA Laureles'),(nb,'qa-poblado','QA Poblado') on conflict (id) do nothing;
  insert into public.landlord_profiles(id,user_id,kind,display_name) values
    (la,ba,'broker','QA Broker A'),(lb,bb,'broker','QA Broker B') on conflict (id) do nothing;
  insert into public.partners(id,profile_id,landlord_profile_id,type,display_name) values
    (pa,ba,la,'agency','QA Agency A'),(pb,bb,lb,'agency','QA Agency B') on conflict (id) do nothing;
  insert into public.partner_members(partner_id,profile_id,role) values
    (pa,ba,'owner'),(pb,bb,'owner') on conflict (partner_id,profile_id) do nothing;
  insert into public.rental_listing_sources(source_key,base_url) values ('qa-fixture','https://example.invalid')
    on conflict (source_key) do nothing;
  -- Unknown coordinates and no invented real photos. The title labels every row.
  insert into public.apartments(id,title,neighborhood_id,landlord_id,bedrooms,furnished,price_monthly,currency,source_key,source_listing_id) values
    (aa,'QA fixture: furnished two-bedroom',na,la,2,true,2400000,'COP','qa-fixture','a'),
    (ab,'QA fixture: furnished three-bedroom',na,lb,3,true,3000000,'COP','qa-fixture','b'),
    ('40000000-0000-4000-8000-000000000003','QA fixture: above budget',na,la,2,true,3500000,'COP','qa-fixture','c'),
    ('40000000-0000-4000-8000-000000000004','QA fixture: different area',nb,lb,2,true,2000000,'COP','qa-fixture','d'),
    ('40000000-0000-4000-8000-000000000005','QA fixture: unfurnished',na,la,2,false,1700000,'COP','qa-fixture','e'),
    ('40000000-0000-4000-8000-000000000006','QA fixture: unknown furnishing',na,lb,2,null,1600000,'COP','qa-fixture','f')
    on conflict (id) do nothing;
  insert into public.idempotency_keys(actor_id,operation,key,request_hash,response,completed_at) values
    (ca,'request_viewing','qa-seed-request',repeat('a',64),jsonb_build_object('lead_id',l1,'showing_id',s1),now()),
    (cb,'request_viewing','qa-seed-request',repeat('b',64),jsonb_build_object('lead_id',l2,'showing_id',s2),now())
    on conflict (actor_id,operation,key) do nothing;
  insert into public.leads(id,user_id,apartment_id,landlord_id,assigned_agent_id,partner_id,idempotency_key) values
    (l1,ca,aa,la,ba,pa,'qa-seed-request'),(l2,cb,ab,lb,bb,pb,'qa-seed-request') on conflict (id) do nothing;
  insert into public.showings(id,lead_id,apartment_id,scheduled_at) values
    (s1,l1,aa,now()+interval '1 day'),(s2,l2,ab,now()+interval '1 day') on conflict (id) do nothing;
end $$;
