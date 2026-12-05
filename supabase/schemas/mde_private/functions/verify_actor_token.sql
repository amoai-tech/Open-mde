CREATE OR REPLACE FUNCTION mde_private.verify_actor_token(p_token text)
  RETURNS uuid
  LANGUAGE plpgsql
  STABLE
  SET search_path TO ''
  AS $function$
declare
  v_payload text;
  v_signature text;
  v_secret text;
  v_expected bytea;
  v_given bytea;
  v_json jsonb;
  v_sub uuid;
  v_iat numeric;
  v_exp numeric;
begin
  if p_token is null or p_token = '' then
    return null;
  end if;
  if array_length(string_to_array(p_token, '.'), 1) <> 2 then
    return null;
  end if;

  -- Hex avoids base64 padding and line wrapping. The signed string is the hex
  -- payload segment, exactly as sent.
  v_payload := lower(regexp_replace(split_part(p_token, '.', 1), '\s', '', 'g'));
  v_signature := lower(regexp_replace(split_part(p_token, '.', 2), '\s', '', 'g'));

  if v_payload !~ '^[0-9a-f]+$'
     or v_signature !~ '^[0-9a-f]+$'
     or length(v_payload) % 2 <> 0
     or length(v_signature) % 2 <> 0 then
    return null;
  end if;

  select k.secret into v_secret
  from mde_private.actor_token_keys k
  order by k.created_at desc
  limit 1;
  if v_secret is null then
    -- A missing key is an operational fault, not a forged token.
    raise exception 'Actor token key not configured' using errcode = 'MDE06';
  end if;

  v_expected := extensions.hmac(
    convert_to(v_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256');

  begin
    v_given := decode(v_signature, 'hex');
  exception when others then
    return null;
  end;

  if v_expected is distinct from v_given then
    return null;
  end if;

  begin
    v_json := convert_from(decode(v_payload, 'hex'), 'UTF8')::jsonb;
  exception when others then
    return null;
  end;

  if v_json->>'aud' is distinct from 'mde-mastra'
     or v_json->>'iss' is distinct from 'mde-profile' then
    return null;
  end if;

  begin
    v_iat := (v_json->>'iat')::numeric;
    v_exp := (v_json->>'exp')::numeric;
  exception when others then
    return null;
  end;

  -- Every token must state its issue time, live no longer than 60 seconds and
  -- still be unexpired. A far-future exp is not a valid long-lived token.
  if v_iat is null or v_exp is null
     or v_iat > extract(epoch from now()) + 5
     or v_exp <= v_iat
     or v_exp - v_iat > 60
     or v_exp < extract(epoch from now()) then
    return null;
  end if;

  begin
    v_sub := (v_json->>'sub')::uuid;
  exception when others then
    return null;
  end;
  return v_sub;
end;
$function$;

GRANT EXECUTE ON FUNCTION "mde_private"."verify_actor_token"(text) TO "mde_business_writer";

GRANT USAGE ON SCHEMA "extensions" TO "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."verify_actor_token"(text) FROM PUBLIC;

COMMENT ON FUNCTION "mde_private"."verify_actor_token"(text) IS 'Verifies an MDE actor token (HMAC-SHA256 over a hex payload; aud=mde-mastra; iss=mde-profile; iat/exp with at most 60 seconds TTL; unexpired) and returns the profile id. MDE06 means the key is not configured. Not granted to any login.';
