-- Dedicated test target only, after applying the identity migration.
begin;
do $$
declare r text;
begin
  if not (select relrowsecurity and relforcerowsecurity from pg_class
          where oid = 'mde_identity.profiles'::regclass) then
    raise exception 'Identity RLS is not enforced';
  end if;
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(r,'mde_identity','USAGE,CREATE')
      or has_any_column_privilege(r,'mde_identity.profiles','SELECT,INSERT,UPDATE,REFERENCES')
      or has_table_privilege(r,'mde_identity.profiles','DELETE,TRUNCATE,TRIGGER') then
      raise exception 'Unexpected identity access for %', r;
    end if;
  end loop;
  if has_any_column_privilege('mde_identity_writer','mde_identity.profiles','UPDATE')
     or has_table_privilege('mde_identity_writer','mde_identity.profiles','DELETE,TRUNCATE,TRIGGER') then
    raise exception 'Writer can mutate existing identities';
  end if;
end $$;
set local role mde_identity_writer;
insert into mde_identity.profiles (issuer,subject)
values ('https://identity-probe.invalid','a'), ('https://identity-probe.invalid','b')
on conflict (issuer,subject) do nothing;
insert into mde_identity.profiles (issuer,subject)
values ('https://identity-probe.invalid','a')
on conflict (issuer,subject) do nothing;
do $$
begin
  if (select count(distinct id) from mde_identity.profiles
      where issuer='https://identity-probe.invalid' and subject in ('a','b')) <> 2 then
    raise exception 'Identity mapping not unique';
  end if;
end $$;
rollback;
