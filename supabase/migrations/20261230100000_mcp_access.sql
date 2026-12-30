-- MCP access tokens, agent-draft audit, and write limits for agent requests.
-- Independent of later logging migrations: this file does not change set_logs.

create table public.mcp_access_tokens (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  token_prefix text not null check (char_length(token_prefix) between 8 and 16),
  token_hash text not null unique check (char_length(token_hash) = 64),
  created_at timestamptz not null default timezone('utc', now()),
  last_used_at timestamptz,
  revoked_at timestamptz,
  unique (id, coach_id)
);

create index mcp_access_tokens_coach_id_idx
  on public.mcp_access_tokens (coach_id, created_at desc);

create table public.session_agent_events (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  session_id uuid not null,
  token_id uuid,
  action text not null check (action in ('created', 'updated')),
  created_at timestamptz not null default timezone('utc', now()),
  constraint session_agent_events_session_fk
    foreign key (session_id, coach_id) references public.sessions (id, coach_id) on delete cascade,
  constraint session_agent_events_token_fk
    foreign key (token_id, coach_id) references public.mcp_access_tokens (id, coach_id) on delete set null
);

create index session_agent_events_session_id_idx
  on public.session_agent_events (coach_id, session_id, created_at desc);

create or replace function public.is_mcp_request()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'trustmebro_mcp', '') = 'true';
$$;

create or replace function public.mcp_token_id()
returns uuid
language sql
stable
security invoker
set search_path = public
as $$
  select nullif(auth.jwt() ->> 'mcp_token_id', '')::uuid;
$$;

create or replace function public.hash_mcp_access_token(p_token text)
returns text
language sql
immutable
security invoker
set search_path = public, extensions
as $$
  select encode(extensions.digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex');
$$;

create or replace function public.create_mcp_access_token(p_name text)
returns table (
  id uuid,
  name text,
  token text,
  token_prefix text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  coach uuid := public.current_coach_id();
  raw_token text;
  token_name text := trim(coalesce(p_name, ''));
  inserted public.mcp_access_tokens;
begin
  if auth.uid() is null or coach is null then
    raise exception 'not authenticated';
  end if;
  if public.is_mcp_request() then
    raise exception 'mcp requests cannot manage access tokens';
  end if;
  if char_length(token_name) < 1 or char_length(token_name) > 80 then
    raise exception 'invalid token name';
  end if;

  raw_token := 'tmb_' || encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.mcp_access_tokens (coach_id, name, token_prefix, token_hash)
  values (coach, token_name, left(raw_token, 12), public.hash_mcp_access_token(raw_token))
  returning * into inserted;

  id := inserted.id;
  name := inserted.name;
  token := raw_token;
  token_prefix := inserted.token_prefix;
  created_at := inserted.created_at;
  return next;
end;
$$;

create or replace function public.revoke_mcp_access_token(p_id uuid)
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
  set revoked_at = timezone('utc', now())
  where id = p_id
    and coach_id = coach
    and revoked_at is null
  returning * into result;

  if not found then
    raise exception 'token not found';
  end if;

  return result;
end;
$$;

create or replace function public.consume_mcp_access_token(p_token_hash text)
returns table (
  token_id uuid,
  coach_id uuid,
  profile_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
declare
  matched public.mcp_access_tokens;
  owner uuid;
begin
  if p_token_hash is null or char_length(p_token_hash) <> 64 then
    return;
  end if;

  select * into matched
  from public.mcp_access_tokens
  where token_hash = p_token_hash
    and revoked_at is null;

  if not found then
    return;
  end if;

  select c.profile_id into owner
  from public.coaches c
  where c.id = matched.coach_id;

  if owner is null then
    return;
  end if;

  update public.mcp_access_tokens
  set last_used_at = timezone('utc', now())
  where id = matched.id;

  token_id := matched.id;
  coach_id := matched.coach_id;
  profile_id := owner;
  return next;
end;
$$;

create or replace function public.enforce_mcp_session_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_mcp_request() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    raise exception 'mcp requests cannot delete sessions';
  end if;

  if tg_op = 'INSERT' then
    new.plan_state := 'draft';
    new.created_by_kind := 'agent';
    new.status := 'planned';
    return new;
  end if;

  if old.plan_state <> 'draft' then
    raise exception 'mcp requests can only update draft sessions';
  end if;
  if new.plan_state <> 'draft' then
    raise exception 'mcp requests cannot confirm sessions';
  end if;
  if new.status is distinct from old.status then
    raise exception 'mcp requests cannot change session status';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_mcp_child_write()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  target_session uuid;
  target_coach uuid;
  parent_state text;
begin
  if not public.is_mcp_request() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    target_session := old.session_id;
    target_coach := old.coach_id;
  else
    target_session := new.session_id;
    target_coach := new.coach_id;
  end if;

  select plan_state into parent_state
  from public.sessions
  where id = target_session
    and coach_id = target_coach;

  if parent_state is distinct from 'draft' then
    raise exception 'mcp requests can only change draft sessions';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.reject_mcp_forbidden_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_mcp_request() then
    raise exception 'mcp requests cannot change this table';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.enforce_mcp_audit_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_mcp_request() then
    raise exception 'only mcp requests can record agent session events';
  end if;
  if new.coach_id is distinct from public.current_coach_id() then
    raise exception 'coach mismatch';
  end if;
  new.token_id := coalesce(new.token_id, public.mcp_token_id());
  return new;
end;
$$;

create trigger sessions_enforce_mcp_write
before insert or update or delete on public.sessions
for each row execute function public.enforce_mcp_session_write();

create trigger session_participants_enforce_mcp_write
before insert or update or delete on public.session_participants
for each row execute function public.enforce_mcp_child_write();

create trigger session_slots_enforce_mcp_write
before insert or update or delete on public.session_slots
for each row execute function public.enforce_mcp_child_write();

create trigger participant_slots_enforce_mcp_write
before insert or update or delete on public.participant_slots
for each row execute function public.enforce_mcp_child_write();

create trigger planned_sets_enforce_mcp_write
before insert or update or delete on public.planned_sets
for each row execute function public.enforce_mcp_child_write();

create trigger set_logs_reject_mcp_write
before insert or update or delete on public.set_logs
for each row execute function public.reject_mcp_forbidden_write();

create trigger clients_reject_mcp_write
before insert or update or delete on public.clients
for each row execute function public.reject_mcp_forbidden_write();

create trigger movements_reject_mcp_write
before insert or update or delete on public.movements
for each row execute function public.reject_mcp_forbidden_write();

create trigger client_contraindications_reject_mcp_write
before insert or update or delete on public.client_contraindications
for each row execute function public.reject_mcp_forbidden_write();

create trigger coaches_reject_mcp_write
before insert or update or delete on public.coaches
for each row execute function public.reject_mcp_forbidden_write();

create trigger profiles_reject_mcp_write
before insert or update or delete on public.profiles
for each row execute function public.reject_mcp_forbidden_write();

create trigger session_agent_events_enforce_insert
before insert on public.session_agent_events
for each row execute function public.enforce_mcp_audit_insert();

alter table public.mcp_access_tokens enable row level security;
alter table public.session_agent_events enable row level security;

revoke all on table public.mcp_access_tokens from anon, authenticated, public;
revoke all on table public.session_agent_events from anon, authenticated, public;

grant select (
  id, coach_id, name, token_prefix, created_at, last_used_at, revoked_at
) on table public.mcp_access_tokens to authenticated;
grant select, insert on table public.session_agent_events to authenticated;

revoke all on function public.is_mcp_request() from public, anon;
revoke all on function public.mcp_token_id() from public, anon;
revoke all on function public.hash_mcp_access_token(text) from public, anon, authenticated;
revoke all on function public.create_mcp_access_token(text) from public, anon;
revoke all on function public.revoke_mcp_access_token(uuid) from public, anon;
revoke all on function public.consume_mcp_access_token(text) from public, anon, authenticated;
revoke all on function public.enforce_mcp_session_write() from public, anon, authenticated;
revoke all on function public.enforce_mcp_child_write() from public, anon, authenticated;
revoke all on function public.reject_mcp_forbidden_write() from public, anon, authenticated;
revoke all on function public.enforce_mcp_audit_insert() from public, anon, authenticated;

grant execute on function public.is_mcp_request() to authenticated;
grant execute on function public.mcp_token_id() to authenticated;
grant execute on function public.create_mcp_access_token(text) to authenticated;
grant execute on function public.revoke_mcp_access_token(uuid) to authenticated;
grant execute on function public.consume_mcp_access_token(text) to service_role;

create policy mcp_access_tokens_select_own
on public.mcp_access_tokens
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy session_agent_events_select_own
on public.session_agent_events
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy session_agent_events_insert_own
on public.session_agent_events
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));
