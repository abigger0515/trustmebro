-- Draft vs confirmed session plans.
-- status remains the later logging lifecycle: planned, in_progress, finished.
-- plan_state is the coach approval state: draft or confirmed.
-- Only confirmed sessions are listed for that day's running and logging.
-- created_by_kind records whether the coach or an agent created the session.
-- Agent-created sessions must start as drafts. created_by_kind cannot change later.

alter table public.sessions
  add column plan_state text not null default 'draft'
    check (plan_state in ('draft', 'confirmed')),
  add column created_by_kind text not null default 'coach'
    check (created_by_kind in ('coach', 'agent'));

create index sessions_coach_day_confirmed_idx
  on public.sessions (coach_id, performed_on, plan_state);

create or replace function public.enforce_session_plan_state()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.created_by_kind = 'agent' and new.plan_state <> 'draft' then
      raise exception 'agent-created sessions must start as drafts';
    end if;
    return new;
  end if;

  if new.created_by_kind is distinct from old.created_by_kind then
    raise exception 'created_by_kind cannot be changed';
  end if;

  return new;
end;
$$;

create trigger sessions_enforce_plan_state
before insert or update on public.sessions
for each row execute function public.enforce_session_plan_state();

revoke all on function public.enforce_session_plan_state() from public, anon, authenticated;
