CREATE OR REPLACE FUNCTION mde_private.business_actor_id()
  RETURNS uuid
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select nullif(current_setting('mde.business_actor_id',true),'')::uuid
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."business_actor_id"() TO "mde_business_reader";

GRANT EXECUTE ON FUNCTION "mde_private"."business_actor_id"() TO "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."business_actor_id"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "mde_private"."business_actor_id"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "mde_private"."business_actor_id"() TO "postgres";
