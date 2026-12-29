-- Phase 1 movement library. Each coach owns their own bilingual catalog.
-- movement_id is the stable external key, unique per coach.
-- CSV rows keep a provided movement_id; new records and CSV rows without one get a generated id.
-- Deactivate with active = false; rows stay readable so later session records can resolve them.

create table public.movements (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  movement_id text not null check (char_length(trim(movement_id)) between 1 and 64),
  name_en text not null check (char_length(trim(name_en)) between 1 and 120),
  name_zh text not null default '' check (char_length(name_zh) <= 120),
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
  laterality text not null default '' check (
    laterality in ('', 'bilateral', 'unilateral', 'alternating')
  ),
  load_type text not null check (load_type in ('kg', 'BW', 'band', 'time')),
  aliases text[] not null default '{}',
  tags text[] not null default '{}',
  active boolean not null default true,
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (coach_id, movement_id),
  unique (id, coach_id)
);

create index movements_coach_id_active_idx on public.movements (coach_id, active);
create index movements_coach_id_pattern_idx on public.movements (coach_id, pattern);

create trigger movements_set_updated_at
before update on public.movements
for each row execute function public.set_updated_at();

alter table public.movements enable row level security;

revoke all on table public.movements from anon, authenticated, public;

grant select, insert, update on table public.movements to authenticated;

create policy movements_select_own
on public.movements
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy movements_insert_own
on public.movements
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy movements_update_own
on public.movements
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (coach_id = (select public.current_coach_id()));
