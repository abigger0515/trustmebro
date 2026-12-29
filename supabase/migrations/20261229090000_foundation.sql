-- Foundation schema for Phase 1: coach profiles, workspaces, and client records.
-- Clients have no accounts in Phase 1; profile_id stays nullable so Phase 2 can link one later.

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  locale text not null default 'en' check (locale in ('en', 'zh-TW')),
  time_zone text not null default 'Asia/Taipei',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.coaches (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  display_name text not null,
  time_zone text not null default 'Asia/Taipei',
  default_currency char(3) not null default 'TWD' check (default_currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  profile_id uuid unique references public.profiles (id) on delete set null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index clients_coach_id_status_idx on public.clients (coach_id, status);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger coaches_set_updated_at
before update on public.coaches
for each row execute function public.set_updated_at();

create trigger clients_set_updated_at
before update on public.clients
for each row execute function public.set_updated_at();

create or replace function public.current_coach_id()
returns uuid
language sql
stable
security invoker
set search_path = public
as $$
  select id from public.coaches where profile_id = (select auth.uid());
$$;

create or replace function public.ensure_coach_workspace(p_display_name text default null)
returns public.coaches
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  coach_name text;
  result public.coaches;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  coach_name := nullif(trim(coalesce(p_display_name, '')), '');
  if coach_name is null then
    coach_name := 'Coach';
  end if;

  insert into public.profiles (id, display_name)
  values (uid, coach_name)
  on conflict (id) do update
    set display_name = coalesce(public.profiles.display_name, excluded.display_name);

  select * into result from public.coaches where profile_id = uid;
  if found then
    return result;
  end if;

  insert into public.coaches (profile_id, display_name, default_currency)
  values (uid, coach_name, 'TWD')
  returning * into result;

  return result;
end;
$$;

alter table public.profiles enable row level security;
alter table public.coaches enable row level security;
alter table public.clients enable row level security;

revoke all on table public.profiles from anon, authenticated, public;
revoke all on table public.coaches from anon, authenticated, public;
revoke all on table public.clients from anon, authenticated, public;
revoke all on function public.current_coach_id() from public, anon;
revoke all on function public.ensure_coach_workspace(text) from public, anon;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.coaches to authenticated;
grant select, insert, update on table public.clients to authenticated;
grant execute on function public.current_coach_id() to authenticated;
grant execute on function public.ensure_coach_workspace(text) to authenticated;

create policy profiles_select_own
on public.profiles
for select
to authenticated
using (id = (select auth.uid()));

create policy profiles_insert_own
on public.profiles
for insert
to authenticated
with check (id = (select auth.uid()));

create policy profiles_update_own
on public.profiles
for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy coaches_select_own
on public.coaches
for select
to authenticated
using (profile_id = (select auth.uid()));

create policy coaches_insert_own
on public.coaches
for insert
to authenticated
with check (profile_id = (select auth.uid()));

create policy coaches_update_own
on public.coaches
for update
to authenticated
using (profile_id = (select auth.uid()))
with check (profile_id = (select auth.uid()));

create policy clients_select_own
on public.clients
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy clients_insert_own
on public.clients
for insert
to authenticated
with check (
  coach_id = (select public.current_coach_id())
  and profile_id is null
);

create policy clients_update_own
on public.clients
for update
to authenticated
using (coach_id = (select public.current_coach_id()))
with check (
  coach_id = (select public.current_coach_id())
  and profile_id is null
);
