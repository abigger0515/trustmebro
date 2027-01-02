-- Shared default movement library (v1). Global rows, not copied per coach.
-- Coaches can hide a default for themselves; they cannot rename, edit, or delete defaults.
-- Custom movements stay on public.movements.

create table public.default_movements (
  id uuid primary key,
  movement_id text not null unique check (char_length(trim(movement_id)) between 1 and 64),
  name_en text not null unique check (char_length(trim(name_en)) between 1 and 120),
  name_zh_tw text not null default '' check (char_length(name_zh_tw) <= 120),
  pattern text not null check (
    pattern in (
      'lower_push',
      'upper_push',
      'upper_push_horizontal',
      'upper_push_vertical',
      'lower_pull',
      'upper_pull',
      'upper_pull_horizontal',
      'upper_pull_vertical',
      'power',
      'carry',
      'core',
      'core_mcgill',
      'wl'
    )
  ),
  equipment text not null default '' check (char_length(equipment) <= 80),
  load_type text not null check (load_type in ('kg', 'BW', 'band', 'time')),
  aliases text[] not null default '{}',
  source text not null default '' check (char_length(source) <= 200),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint default_movements_load_type_from_equipment check (
    load_type = case
      when equipment = 'Bodyweight' then 'BW'
      when equipment = 'Band' then 'band'
      else 'kg'
    end
  )
);

create index default_movements_pattern_idx on public.default_movements (pattern);

create trigger default_movements_set_updated_at
before update on public.default_movements
for each row execute function public.set_updated_at();

create table public.hidden_default_movements (
  coach_id uuid not null references public.coaches (id) on delete cascade,
  default_movement_id uuid not null references public.default_movements (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (coach_id, default_movement_id)
);

create index hidden_default_movements_coach_id_idx
  on public.hidden_default_movements (coach_id);

alter table public.default_movements enable row level security;
alter table public.hidden_default_movements enable row level security;

revoke all on table public.default_movements from anon, authenticated, public;
revoke all on table public.hidden_default_movements from anon, authenticated, public;

grant select on table public.default_movements to authenticated;
grant select, insert, delete on table public.hidden_default_movements to authenticated;

create policy default_movements_select_authenticated
on public.default_movements
for select
to authenticated
using (true);

create policy hidden_default_movements_select_own
on public.hidden_default_movements
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy hidden_default_movements_insert_own
on public.hidden_default_movements
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy hidden_default_movements_delete_own
on public.hidden_default_movements
for delete
to authenticated
using (coach_id = (select public.current_coach_id()));

-- Session rows previously required a coach-owned movement via composite FKs.
-- Defaults are global, so references now accept either the coach catalog or a default.
alter table public.client_contraindications
  drop constraint client_contraindications_movement_fk,
  drop constraint client_contraindications_substitute_fk;

alter table public.session_slots
  drop constraint session_slots_movement_fk;

alter table public.participant_slots
  drop constraint participant_slots_movement_fk;

alter table public.set_logs
  drop constraint set_logs_movement_fk;

alter table public.logging_slots
  drop constraint logging_slots_movement_fk;

alter table public.set_drafts
  drop constraint set_drafts_movement_fk;

create or replace function public.coach_can_use_movement(p_coach_id uuid, p_movement_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_movement_id is null
    or exists (
      select 1
      from public.movements
      where id = p_movement_id
        and coach_id = p_coach_id
    )
    or exists (
      select 1
      from public.default_movements
      where id = p_movement_id
    );
$$;

revoke all on function public.coach_can_use_movement(uuid, uuid) from public, anon;
grant execute on function public.coach_can_use_movement(uuid, uuid) to authenticated;

create or replace function public.enforce_coach_movement_ref()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.coach_can_use_movement(new.coach_id, new.movement_id) then
    raise exception 'movement is not available to this coach'
      using errcode = '23503';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_coach_substitute_movement_ref()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.coach_can_use_movement(new.coach_id, new.substitute_movement_id) then
    raise exception 'substitute movement is not available to this coach'
      using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger client_contraindications_zz_movement_ref
before insert or update of coach_id, movement_id, substitute_movement_id
on public.client_contraindications
for each row execute function public.enforce_coach_movement_ref();

create trigger client_contraindications_zz_substitute_ref
before insert or update of coach_id, movement_id, substitute_movement_id
on public.client_contraindications
for each row execute function public.enforce_coach_substitute_movement_ref();

create trigger session_slots_zz_movement_ref
before insert or update of coach_id, movement_id
on public.session_slots
for each row execute function public.enforce_coach_movement_ref();

create trigger participant_slots_zz_movement_ref
before insert or update of coach_id, movement_id
on public.participant_slots
for each row execute function public.enforce_coach_movement_ref();

create trigger set_logs_zz_movement_ref
before insert or update of coach_id, movement_id
on public.set_logs
for each row execute function public.enforce_coach_movement_ref();

create trigger logging_slots_zz_movement_ref
before insert or update of coach_id, movement_id
on public.logging_slots
for each row execute function public.enforce_coach_movement_ref();

create trigger set_drafts_zz_movement_ref
before insert or update of coach_id, movement_id
on public.set_drafts
for each row execute function public.enforce_coach_movement_ref();

create or replace function public.resolve_coach_movement(p_coach_id uuid, p_movement_id uuid)
returns table (id uuid, load_type text)
language sql
stable
security definer
set search_path = public
as $$
  select movements.id, movements.load_type
  from public.movements
  where movements.id = p_movement_id
    and movements.coach_id = p_coach_id
  union all
  select default_movements.id, default_movements.load_type
  from public.default_movements
  where default_movements.id = p_movement_id
  limit 1;
$$;

revoke all on function public.resolve_coach_movement(uuid, uuid) from public, anon, authenticated;
