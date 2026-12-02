-- Disposable combined catalog probe; all fixtures synthetic and rolled back.
begin;
insert into public.profiles (id,identity_issuer,identity_subject,email)
values ('10000000-0000-0000-0000-000000000001','qa-rentals','broker','qa@example.invalid');
insert into public.landlord_profiles(id,user_id,kind,display_name)
values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','broker','Synthetic QA broker');
insert into public.neighborhoods(id,slug,name) values
  ('30000000-0000-0000-0000-000000000001','qa-laureles','QA Laureles'),
  ('30000000-0000-0000-0000-000000000002','qa-poblado','QA Poblado');
insert into public.rental_listing_sources(source_key,base_url) values ('qa-source','https://example.invalid');
insert into public.apartments(id,title,neighborhood_id,landlord_id,price_monthly,currency,bedrooms,furnished,latitude,longitude)
select v.id::uuid,v.title,
  ('30000000-0000-0000-0000-00000000000'||v.area)::uuid,
  '20000000-0000-0000-0000-000000000001',v.price,v.currency,v.beds,v.furnished,v.lat,v.lng
from (values
 ('40000000-0000-0000-0000-000000000001','QA matching cheap',1,2400000,'COP',2,true,6.24::numeric,-75.59::numeric),
 ('40000000-0000-0000-0000-000000000002','QA matching boundary',1,3000000,'COP',3,true,null,null),
 ('40000000-0000-0000-0000-000000000003','QA expensive',1,3100000,'COP',2,true,null,null),
 ('40000000-0000-0000-0000-000000000004','QA wrong area',2,2000000,'COP',2,true,null,null),
 ('40000000-0000-0000-0000-000000000005','QA unknown furnishing',1,1900000,'COP',2,null,null,null),
 ('40000000-0000-0000-0000-000000000006','QA USD',1,900,'USD',2,true,null,null),
 ('40000000-0000-0000-0000-000000000007','QA wrong bedrooms',1,1600000,'COP',1,true,null,null),
 ('40000000-0000-0000-0000-000000000008','QA unknown price',1,null,'COP',2,true,null,null)
) as v(id,title,area,price,currency,beds,furnished,lat,lng);
insert into public.rental_listing_images(listing_id,storage_path,sort_order) values
 ('40000000-0000-0000-0000-000000000001','qa/second.jpg',2),
 ('40000000-0000-0000-0000-000000000001','qa/first.jpg',1);

do $$ begin
  begin
    update public.apartments set latitude=6.2 where title='QA matching boundary';
    raise exception 'Half coordinate pair accepted';
  exception when check_violation then null; end;
  update public.apartments set source_key='qa-source',source_listing_id='qa-001'
    where title='QA matching cheap';
  begin
    update public.apartments set source_key='qa-source',source_listing_id='qa-001'
      where title='QA matching boundary';
    raise exception 'Duplicate source identity accepted';
  exception when unique_violation then null; end;
  begin
    update public.apartments set landlord_id=gen_random_uuid() where title='QA matching boundary';
    raise exception 'Orphaned owner accepted';
  exception when foreign_key_violation then null; end;
end $$;
-- Simulate a restricted dedicated login, not the migration owner. In this
-- disposable database the original superuser may set session authorization.
create role mde_rental_qa_login login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant mde_rental_reader to mde_rental_qa_login with inherit false, set true;
set local session authorization mde_rental_qa_login;
do $$ begin
  if session_user <> 'mde_rental_qa_login' then raise exception 'Expected restricted login'; end if;
  begin perform title from public.apartments; raise exception 'Login inherited table privileges';
  exception when insufficient_privilege then null; end;
end $$;
set local role mde_rental_reader;
do $$
declare ids uuid[]; paths text[]; pin numeric;
begin
  select array_agg(s.id), (array_agg(s.latitude))[1] into ids,pin
    from mde_private.search_rentals('qa-laureles',3000000,'COP',2,true,20) s;
  if ids is distinct from array['40000000-0000-0000-0000-000000000001'::uuid,'40000000-0000-0000-0000-000000000002'::uuid] or pin is distinct from 6.24 then
    raise exception 'Structured filters or deterministic order incorrect';
  end if;
  select image_paths into paths from mde_private.search_rentals('qa-laureles',3000000,'COP',2,true,1);
  if paths is distinct from array['qa/first.jpg','qa/second.jpg'] then raise exception 'Image order incorrect'; end if;
  if (select count(*) from mde_private.search_rentals('qa-laureles',100000,'COP',2,true,20)) <> 0 then
    raise exception 'Invented result for empty search';
  end if;
  begin perform mde_private.search_rentals(p_limit => 0); raise exception 'Invalid limit accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_limit => 100); raise exception 'Oversized limit accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_limit => null); raise exception 'Null limit accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_currency => 'cop'); raise exception 'Lowercase currency accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_currency => null); raise exception 'Null currency accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_max_monthly => -1); raise exception 'Negative budget accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_max_monthly => 'NaN'); raise exception 'NaN budget accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_min_bedrooms => -1); raise exception 'Negative bedrooms accepted';
  exception when invalid_parameter_value then null; end;
  begin perform mde_private.search_rentals(p_neighborhood_slug => ' QA '); raise exception 'Malformed neighborhood accepted';
  exception when invalid_parameter_value then null; end;
  begin perform landlord_id from public.apartments; raise exception 'Private owner leaked';
  exception when insufficient_privilege then null; end;
  begin perform mde_private.ensure_profile('qa-rentals','forged','x@example.invalid',null); raise exception 'Rental reader can provision profiles';
  exception when insufficient_privilege then null; end;
  begin perform email from public.profiles; raise exception 'Private profile leaked';
  exception when insufficient_privilege then null; end;
  begin update public.apartments set title='Unauthorized'; raise exception 'Reader can write';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
reset session authorization;
set local role anon;
do $$ begin
  begin perform title from public.apartments; raise exception 'Anonymous catalog access';
  exception when insufficient_privilege then null; end;
  begin perform mde_private.search_rentals(); raise exception 'Anonymous RPC access';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
do $$ begin
  begin perform title from public.apartments; raise exception 'Unmapped auth catalog access';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare r text;
declare signature text := 'mde_private.search_rentals(text,numeric,text,integer,boolean,integer)';
begin
  if not has_function_privilege('mde_rental_reader',signature,'EXECUTE') then
    raise exception 'Catalog reader lacks search execute privilege';
  end if;
  foreach r in array array['anon','authenticated','service_role','mde_profile_runtime','mde_profile_writer'] loop
    if has_function_privilege(r,signature,'EXECUTE') then
      raise exception 'Unexpected search execute privilege: %',r;
    end if;
  end loop;
  if (select count(*) from public.apartments) <> 8 then raise exception 'Fixture count changed'; end if;
  if exists(select 1 from pg_class where oid in ('public.apartments'::regclass,'public.landlord_profiles'::regclass,'public.rental_listing_images'::regclass,'public.rental_listing_sources'::regclass) and not relrowsecurity) then raise exception 'RLS missing'; end if;
end $$;
rollback;
