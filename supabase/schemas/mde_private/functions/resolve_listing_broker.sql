CREATE OR REPLACE FUNCTION mde_private.resolve_listing_broker(p_apartment_id uuid)
  RETURNS TABLE (
    landlord_id uuid,
    agent_id    uuid
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select a.landlord_id,
         case when exists (
           select 1
           from public.user_roles ur
           where ur.user_id = lp.user_id
             and ur.role in ('broker', 'owner')
             and ur.revoked_at is null
             and (ur.expires_at is null or ur.expires_at > now())
         ) then lp.user_id else null end
  from public.apartments a
  join public.landlord_profiles lp on lp.id = a.landlord_id
  where a.id = p_apartment_id;
$function$;

REVOKE ALL ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) TO "mde_business_writer";

COMMENT ON FUNCTION "mde_private"."resolve_listing_broker"(uuid) IS 'Returns the landlord and assigned broker user for one apartment. SECURITY DEFINER so the writer needs no broad apartments/landlord_profiles lookup policy.';
