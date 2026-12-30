-- Phase 1 session planning, completed set logs, and coach-only contraindications.
-- Later logging, Finish, and import work read and write these tables.
-- Homework sessions are stored with session_type = homework so later Finish can skip package consumption.
-- Default session length is 60 minutes.

alter table public.clients
  add constraint clients_id_coach_id_key unique (id, coach_id);

create table public.client_contraindications (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  client_id uuid not null,
  movement_id uuid,
  tag text,
  description text not null default '' check (char_length(description) <= 500),
  substitute_movement_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, coach_id),
  constraint client_contraindications_client_fk
    foreign key (client_id, coach_id) references public.clients (id, coach_id) on delete cascade,
  constraint client_contraindications_movement_fk
    foreign key (movement_id, coach_id) references public.movements (id, coach_id),
  constraint client_contraindications_substitute_fk
    foreign key (substitute_movement_id, coach_id) references public.movements (id, coach_id),
  constraint client_contraindications_target_chk check (
    (
      movement_id is not null
      and tag is null
    )
    or (
      movement_id is null
      and tag is not null
      and char_length(trim(tag)) between 1 and 80
    )
  )
);

create index client_contraindications_client_id_idx
  on public.client_contraindications (coach_id, client_id);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  performed_on date not null,
  session_type text not null default 'one_to_one'
    check (session_type in ('one_to_one', 'group', 'homework')),
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'finished')),
  duration_minutes integer not null default 60
    check (duration_minutes between 15 and 240),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, coach_id)
);

create index sessions_coach_id_performed_on_idx
  on public.sessions (coach_id, performed_on desc, created_at desc);

create table public.session_participants (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null,
  session_id uuid not null,
  client_id uuid not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (session_id, client_id),
  unique (id, coach_id),
  constraint session_participants_session_fk
    foreign key (session_id, coach_id) references public.sessions (id, coach_id) on delete cascade,
  constraint session_participants_client_fk
    foreign key (client_id, coach_id) references public.clients (id, coach_id)
);

create index session_participants_client_id_idx
  on public.session_participants (coach_id, client_id);

create table public.session_slots (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null,
  session_id uuid not null,
  position integer not null check (position >= 1),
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
  movement_id uuid,
  set_count integer not null default 3 check (set_count between 1 and 20),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (session_id, position),
  unique (id, coach_id),
  constraint session_slots_session_fk
    foreign key (session_id, coach_id) references public.sessions (id, coach_id) on delete cascade,
  constraint session_slots_movement_fk
    foreign key (movement_id, coach_id) references public.movements (id, coach_id)
);

create table public.participant_slots (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null,
  session_id uuid not null,
  participant_id uuid not null,
  slot_id uuid not null,
  movement_id uuid,
  contraindication_decision text not null default 'none'
    check (contraindication_decision in ('none', 'substituted', 'kept')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (participant_id, slot_id),
  unique (id, coach_id),
  constraint participant_slots_session_fk
    foreign key (session_id, coach_id) references public.sessions (id, coach_id) on delete cascade,
  constraint participant_slots_participant_fk
    foreign key (participant_id, coach_id) references public.session_participants (id, coach_id) on delete cascade,
  constraint participant_slots_slot_fk
    foreign key (slot_id, coach_id) references public.session_slots (id, coach_id) on delete cascade,
  constraint participant_slots_movement_fk
    foreign key (movement_id, coach_id) references public.movements (id, coach_id)
);

create table public.planned_sets (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null,
  session_id uuid not null,
  participant_id uuid not null,
  slot_id uuid not null,
  set_number integer not null check (set_number >= 1),
  load_kg numeric(6, 2),
  band_label text check (band_label is null or char_length(band_label) <= 40),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  reps integer check (reps is null or reps >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (participant_id, slot_id, set_number),
  unique (id, coach_id),
  constraint planned_sets_session_fk
    foreign key (session_id, coach_id) references public.sessions (id, coach_id) on delete cascade,
  constraint planned_sets_participant_fk
    foreign key (participant_id, coach_id) references public.session_participants (id, coach_id) on delete cascade,
  constraint planned_sets_slot_fk
    foreign key (slot_id, coach_id) references public.session_slots (id, coach_id) on delete cascade
);

create table public.set_logs (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  client_id uuid not null,
  session_id uuid,
  slot_id uuid,
  movement_id uuid not null,
  performed_on date not null,
  set_number integer not null check (set_number >= 1),
  load_type text not null check (load_type in ('kg', 'BW', 'band', 'time')),
  load_kg numeric(6, 2),
  band_label text check (band_label is null or char_length(band_label) <= 40),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  reps integer check (reps is null or reps >= 0),
  rpe numeric(3, 1) check (rpe is null or (rpe >= 0 and rpe <= 10)),
  notes text not null default '' check (char_length(notes) <= 2000),
  author_profile_id uuid references public.profiles (id) on delete set null,
  import_source text check (import_source is null or char_length(import_source) <= 200),
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, coach_id),
  constraint set_logs_client_fk
    foreign key (client_id, coach_id) references public.clients (id, coach_id),
  constraint set_logs_session_fk
    foreign key (session_id, coach_id) references public.sessions (id, coach_id) on delete set null,
  constraint set_logs_slot_fk
    foreign key (slot_id, coach_id) references public.session_slots (id, coach_id) on delete set null,
  constraint set_logs_movement_fk
    foreign key (movement_id, coach_id) references public.movements (id, coach_id)
);

create index set_logs_client_movement_idx
  on public.set_logs (coach_id, client_id, movement_id, performed_on desc, created_at desc, set_number desc);

create trigger client_contraindications_set_updated_at
before update on public.client_contraindications
for each row execute function public.set_updated_at();

create trigger sessions_set_updated_at
before update on public.sessions
for each row execute function public.set_updated_at();

create trigger session_slots_set_updated_at
before update on public.session_slots
for each row execute function public.set_updated_at();

create trigger participant_slots_set_updated_at
before update on public.participant_slots
for each row execute function public.set_updated_at();

create trigger planned_sets_set_updated_at
before update on public.planned_sets
for each row execute function public.set_updated_at();

alter table public.client_contraindications enable row level security;
alter table public.sessions enable row level security;
alter table public.session_participants enable row level security;
alter table public.session_slots enable row level security;
alter table public.participant_slots enable row level security;
alter table public.planned_sets enable row level security;
alter table public.set_logs enable row level security;

revoke all on table public.client_contraindications from anon, authenticated, public;
revoke all on table public.sessions from anon, authenticated, public;
revoke all on table public.session_participants from anon, authenticated, public;
revoke all on table public.session_slots from anon, authenticated, public;
revoke all on table public.participant_slots from anon, authenticated, public;
revoke all on table public.planned_sets from anon, authenticated, public;
revoke all on table public.set_logs from anon, authenticated, public;

grant select, insert, update, delete on table public.client_contraindications to authenticated;
grant select, insert, update, delete on table public.sessions to authenticated;
grant select, insert, update, delete on table public.session_participants to authenticated;
grant select, insert, update, delete on table public.session_slots to authenticated;
grant select, insert, update, delete on table public.participant_slots to authenticated;
grant select, insert, update, delete on table public.planned_sets to authenticated;
grant select, insert on table public.set_logs to authenticated;

create policy client_contraindications_select_own
on public.client_contraindications
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy client_contraindications_insert_own
on public.client_contraindications
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy client_contraindications_update_own
on public.client_contraindications
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (coach_id = (select public.current_coach_id()));

create policy client_contraindications_delete_own
on public.client_contraindications
for delete
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy sessions_select_own
on public.sessions
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy sessions_insert_own
on public.sessions
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy sessions_update_own
on public.sessions
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (coach_id = (select public.current_coach_id()));

create policy sessions_delete_own
on public.sessions
for delete
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy session_participants_select_own
on public.session_participants
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy session_participants_insert_own
on public.session_participants
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy session_participants_update_own
on public.session_participants
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (coach_id = (select public.current_coach_id()));

create policy session_participants_delete_own
on public.session_participants
for delete
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy session_slots_select_own
on public.session_slots
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy session_slots_insert_own
on public.session_slots
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy session_slots_update_own
on public.session_slots
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (coach_id = (select public.current_coach_id()));

create policy session_slots_delete_own
on public.session_slots
for delete
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy participant_slots_select_own
on public.participant_slots
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy participant_slots_insert_own
on public.participant_slots
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy participant_slots_update_own
on public.participant_slots
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (coach_id = (select public.current_coach_id()));

create policy participant_slots_delete_own
on public.participant_slots
for delete
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy planned_sets_select_own
on public.planned_sets
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy planned_sets_insert_own
on public.planned_sets
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));

create policy planned_sets_update_own
on public.planned_sets
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (coach_id = (select public.current_coach_id()));

create policy planned_sets_delete_own
on public.planned_sets
for delete
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy set_logs_select_own
on public.set_logs
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy set_logs_insert_own
on public.set_logs
for insert
to authenticated
with check (coach_id = (select public.current_coach_id()));
