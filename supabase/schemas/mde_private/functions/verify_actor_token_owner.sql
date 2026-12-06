do $$
begin
  execute 'grant create on schema mde_private to mde_token_verifier';
  execute 'alter function mde_private.verify_actor_token(text) owner to mde_token_verifier';
  execute 'revoke create on schema mde_private from mde_token_verifier';
exception when others then
  execute 'revoke create on schema mde_private from mde_token_verifier';
  raise;
end $$;
