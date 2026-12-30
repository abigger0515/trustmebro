-- Allow Undo after a coach revokes an MCP token. Restore clears revoked_at
-- on a token that still belongs to the signed-in coach.

create or replace function public.restore_mcp_access_token(p_id uuid)
returns public.mcp_access_tokens
language plpgsql
security definer
set search_path = public
as $$
declare
  coach uuid := public.current_coach_id();
  result public.mcp_access_tokens;
begin
  if auth.uid() is null or coach is null then
    raise exception 'not authenticated';
  end if;
  if public.is_mcp_request() then
    raise exception 'mcp requests cannot manage access tokens';
  end if;

  update public.mcp_access_tokens
  set revoked_at = null
  where id = p_id
    and coach_id = coach
    and revoked_at is not null
  returning * into result;

  if not found then
    raise exception 'token not found';
  end if;

  return result;
end;
$$;

revoke all on function public.restore_mcp_access_token(uuid) from public, anon;
grant execute on function public.restore_mcp_access_token(uuid) to authenticated;
