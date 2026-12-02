CREATE OR REPLACE FUNCTION mde_private.audit_user_role()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  event_action text;
  operator_id uuid := nullif(current_setting('mde.role_actor_id',true),'')::uuid;
  maintenance_mode boolean := coalesce(current_setting('mde.role_maintenance',true) = 'on',false);
begin
  if (operator_id is null and not (session_user = 'postgres' and maintenance_mode))
     or (operator_id is not null and maintenance_mode) then
    raise exception 'Verified role change actor required' using errcode='42501';
  end if;
  if tg_op = 'INSERT' then
    insert into mde_private.user_role_events(user_role_id,actor_id,maintenance,action,new_state)
    values (new.id,operator_id,maintenance_mode,'grant',to_jsonb(new));
    return new;
  end if;
  if new.id is distinct from old.id or new.user_id is distinct from old.user_id
    or new.role is distinct from old.role then
    raise exception 'Role identity cannot change' using errcode = '22023';
  end if;
  if (new.granted_by,new.granted_at,new.expires_at,new.revoked_at)
    is not distinct from (old.granted_by,old.granted_at,old.expires_at,old.revoked_at) then
    return new;
  end if;
  event_action := case when old.revoked_at is null and new.revoked_at is not null then 'revoke'
    when old.revoked_at is not null and new.revoked_at is null then 'restore'
    else 'change' end;
  insert into mde_private.user_role_events(user_role_id,actor_id,maintenance,action,previous_state,new_state)
  values (new.id,operator_id,maintenance_mode,event_action,to_jsonb(old),to_jsonb(new));
  return new;
end $function$;

REVOKE ALL ON FUNCTION "mde_private"."audit_user_role"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."audit_user_role"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."audit_user_role"() TO "postgres";
