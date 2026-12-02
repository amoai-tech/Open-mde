CREATE OR REPLACE FUNCTION mde_private.prevent_role_history_removal()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
begin
  raise exception 'Role history is append-only; revoke instead of deleting a role' using errcode = '42501';
end $function$;

REVOKE ALL ON FUNCTION "mde_private"."prevent_role_history_removal"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."prevent_role_history_removal"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."prevent_role_history_removal"() TO "postgres";
