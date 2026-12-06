CREATE OR REPLACE FUNCTION mde_private.verify_actor_token(p_token text)
  RETURNS uuid
  LANGUAGE plpgsql
  VOLATILE
  SECURITY DEFINER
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
  v_diff integer := 0;
  v_i integer;
begin
  -- Bound the input before splitting or decoding it.
  if p_token is null or p_token = '' or length(p_token) > 4096 then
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
     or length(v_signature) <> 64 then
    return null;
  end if;

  select k.secret into v_secret
  from mde_private.actor_token_keys k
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

  -- A SHA-256 HMAC is exactly 32 bytes. Reject truncation and extension before
  -- comparing, then fold all 32 bytes without early exit.
  if length(v_expected) <> 32 or length(v_given) <> 32 then
    return null;
  end if;
  for v_i in 0..31 loop
    v_diff := v_diff | (get_byte(v_expected, v_i) # get_byte(v_given, v_i));
  end loop;
  if v_diff <> 0 then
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

  -- Use the actual statement time, not the transaction snapshot. Every token
  -- must state its issue time, live no longer than 60 seconds and be unexpired.
  if v_iat is null or v_exp is null
     or v_iat > extract(epoch from clock_timestamp()) + 5
     or v_exp <= v_iat
     or v_exp - v_iat > 60
     or v_exp < extract(epoch from clock_timestamp()) then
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

GRANT USAGE ON SCHEMA "mde_private" TO "mde_token_verifier";

GRANT USAGE ON SCHEMA "extensions" TO "mde_token_verifier";

GRANT EXECUTE ON FUNCTION "mde_private"."verify_actor_token"(text) TO "mde_business_writer";

REVOKE ALL ON FUNCTION "mde_private"."verify_actor_token"(text) FROM PUBLIC;

COMMENT ON FUNCTION "mde_private"."verify_actor_token"(text) IS 'Verifies an MDE actor token (HMAC-SHA256 over a hex payload; aud=mde-mastra; iss=mde-profile; iat/exp with at most 60 seconds TTL; unexpired) and returns the profile id. Runs as the non-login mde_token_verifier. MDE06 means the key is not configured. Not granted to any login.';
