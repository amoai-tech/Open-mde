-- Run on the dedicated MDE business database only; all probe objects roll back.
begin;
set local role postgres;
create table public.mde_security_defaults_probe (id bigint generated always as identity primary key);
create sequence public.mde_security_defaults_sequence_probe;
create function public.mde_security_defaults_function_probe() returns integer language sql as $$ select 1 $$;
do $$
declare r text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.mde_security_defaults_probe'::regclass) then
    raise exception 'Automatic RLS is not enabled';
  end if;
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'public.mde_security_defaults_probe','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       or has_sequence_privilege(r,'public.mde_security_defaults_sequence_probe','USAGE,SELECT,UPDATE')
       or has_function_privilege(r,'public.mde_security_defaults_function_probe()','EXECUTE')
       or has_function_privilege(r,'public.rls_auto_enable()','EXECUTE') then
      raise exception 'Unexpected automatic grant to %', r;
    end if;
  end loop;
end $$;
rollback;
