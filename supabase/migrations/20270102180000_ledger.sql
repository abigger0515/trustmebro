-- Append-only package and payment ledger (issue #6).
-- Balances and paid status are derived from ledger_entries; they are never stored as editable numbers.
-- Corrections append a reversing entry with a required reason. UPDATE and DELETE are rejected.
-- Issue #7 Finish must call public.consume_package_session(...) inside its transaction.
-- See docs/LEDGER.md.

alter table public.clients
  add column billing text not null default 'billed'
    check (billing in ('billed', 'non_billed'));

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  client_id uuid not null,
  block_number integer not null check (block_number >= 1),
  capacity integer not null check (capacity between 1 and 99),
  agreed_price_minor bigint not null check (agreed_price_minor >= 0),
  per_session_rate_minor bigint check (
    per_session_rate_minor is null or per_session_rate_minor >= 0
  ),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  payment_timing text not null check (payment_timing in ('prepaid', 'postpaid')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, coach_id),
  unique (client_id, block_number),
  constraint packages_client_fk
    foreign key (client_id, coach_id) references public.clients (id, coach_id)
);

create index packages_client_id_idx on public.packages (coach_id, client_id, block_number);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  client_id uuid not null,
  package_id uuid,
  kind text not null check (
    kind in ('session_credit', 'session_consumed', 'payment', 'complimentary', 'reversal')
  ),
  session_delta integer not null default 0,
  amount_minor bigint not null default 0,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  session_id uuid,
  attendance_event_id uuid,
  reversed_entry_id uuid references public.ledger_entries (id),
  reason text check (reason is null or char_length(trim(reason)) between 1 and 500),
  paid_on date,
  method text check (method is null or char_length(method) <= 40),
  note text not null default '' check (char_length(note) <= 500),
  actor_profile_id uuid not null references public.profiles (id),
  idempotency_key uuid not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, coach_id),
  unique (coach_id, idempotency_key),
  constraint ledger_entries_client_fk
    foreign key (client_id, coach_id) references public.clients (id, coach_id),
  constraint ledger_entries_package_fk
    foreign key (package_id, coach_id) references public.packages (id, coach_id),
  constraint ledger_entries_session_fk
    foreign key (session_id, coach_id) references public.sessions (id, coach_id),
  constraint ledger_entries_kind_shape_chk check (
    (
      kind = 'session_credit'
      and session_delta > 0
      and amount_minor = 0
      and reversed_entry_id is null
    )
    or (
      kind = 'session_consumed'
      and session_delta = -1
      and amount_minor = 0
      and reversed_entry_id is null
    )
    or (
      kind = 'payment'
      and session_delta = 0
      and amount_minor > 0
      and reversed_entry_id is null
    )
    or (
      kind = 'complimentary'
      and session_delta > 0
      and amount_minor = 0
      and reversed_entry_id is null
    )
    or (
      kind = 'reversal'
      and reversed_entry_id is not null
      and reason is not null
    )
  )
);

create index ledger_entries_client_id_idx
  on public.ledger_entries (coach_id, client_id, created_at, id);

create unique index ledger_entries_consume_session_uidx
  on public.ledger_entries (session_id, client_id)
  where kind = 'session_consumed' and session_id is not null;

create unique index ledger_entries_one_reversal_uidx
  on public.ledger_entries (reversed_entry_id)
  where kind = 'reversal' and reversed_entry_id is not null;

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  actor_profile_id uuid not null references public.profiles (id),
  action text not null check (char_length(action) between 1 and 80),
  entity_type text not null check (char_length(entity_type) between 1 and 80),
  entity_id uuid not null,
  reason text check (reason is null or char_length(reason) <= 500),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index audit_events_coach_id_idx
  on public.audit_events (coach_id, created_at desc);

create or replace function public.reject_append_only_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception '% is append-only', tg_table_name;
end;
$$;

create trigger packages_reject_update
before update on public.packages
for each row execute function public.reject_append_only_mutation();

create trigger packages_reject_delete
before delete on public.packages
for each row execute function public.reject_append_only_mutation();

create trigger ledger_entries_reject_update
before update on public.ledger_entries
for each row execute function public.reject_append_only_mutation();

create trigger ledger_entries_reject_delete
before delete on public.ledger_entries
for each row execute function public.reject_append_only_mutation();

create trigger audit_events_reject_update
before update on public.audit_events
for each row execute function public.reject_append_only_mutation();

create trigger audit_events_reject_delete
before delete on public.audit_events
for each row execute function public.reject_append_only_mutation();

create or replace function public.ledger_require_coach()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  coach uuid;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  select id into coach from public.coaches where profile_id = uid;
  if coach is null then
    raise exception 'no coach workspace';
  end if;
  return coach;
end;
$$;

create or replace function public.ledger_existing_result(p_coach uuid, p_key uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  entry public.ledger_entries;
begin
  if p_key is null then
    raise exception 'idempotency key is required';
  end if;
  select * into entry
  from public.ledger_entries
  where coach_id = p_coach
    and idempotency_key = p_key;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'status', 'duplicate',
    'entry_id', entry.id,
    'kind', entry.kind,
    'client_id', entry.client_id,
    'package_id', entry.package_id
  );
end;
$$;

create or replace function public.ledger_write_audit(
  p_coach uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_reason text,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_events (
    coach_id, actor_profile_id, action, entity_type, entity_id, reason, payload
  ) values (
    p_coach, auth.uid(), p_action, p_entity_type, p_entity_id, p_reason, coalesce(p_payload, '{}'::jsonb)
  );
end;
$$;

create or replace function public.ledger_client_remaining(p_coach uuid, p_client uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(session_delta), 0)::integer
  from public.ledger_entries
  where coach_id = p_coach
    and client_id = p_client;
$$;

create or replace function public.ledger_package_remaining(p_coach uuid, p_package uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(session_delta), 0)::integer
  from public.ledger_entries
  where coach_id = p_coach
    and package_id = p_package;
$$;

create or replace function public.create_package(
  p_client_id uuid,
  p_capacity integer,
  p_payment_timing text,
  p_idempotency_key uuid,
  p_agreed_price_minor bigint default null,
  p_per_session_rate_minor bigint default null,
  p_currency text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  coach uuid;
  existing jsonb;
  client_row public.clients;
  coach_row public.coaches;
  price bigint;
  rate bigint;
  currency char(3);
  next_block integer;
  package_row public.packages;
  entry_row public.ledger_entries;
begin
  coach := public.ledger_require_coach();
  existing := public.ledger_existing_result(coach, p_idempotency_key);
  if existing is not null then
    return existing;
  end if;

  select * into client_row
  from public.clients
  where id = p_client_id
    and coach_id = coach
  for update;
  if not found then
    raise exception 'client not found';
  end if;
  if client_row.billing = 'non_billed' then
    raise exception 'non-billed clients have no packages';
  end if;
  if p_capacity is null or p_capacity < 1 or p_capacity > 99 then
    raise exception 'invalid block size';
  end if;
  if p_payment_timing not in ('prepaid', 'postpaid') then
    raise exception 'invalid payment timing';
  end if;

  rate := p_per_session_rate_minor;
  price := p_agreed_price_minor;
  if price is null and rate is not null then
    price := rate * p_capacity;
  end if;
  if price is null or price < 0 then
    raise exception 'price is required';
  end if;
  if rate is not null and rate < 0 then
    raise exception 'invalid rate';
  end if;

  select * into coach_row from public.coaches where id = coach;
  currency := upper(coalesce(nullif(trim(p_currency), ''), coach_row.default_currency));
  if currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid currency';
  end if;

  select coalesce(max(block_number), 0) + 1 into next_block
  from public.packages
  where coach_id = coach
    and client_id = p_client_id;

  insert into public.packages (
    coach_id, client_id, block_number, capacity, agreed_price_minor,
    per_session_rate_minor, currency, payment_timing
  ) values (
    coach, p_client_id, next_block, p_capacity, price, rate, currency, p_payment_timing
  )
  returning * into package_row;

  insert into public.ledger_entries (
    coach_id, client_id, package_id, kind, session_delta, amount_minor, currency,
    actor_profile_id, idempotency_key, note
  ) values (
    coach, p_client_id, package_row.id, 'session_credit', p_capacity, 0, currency,
    auth.uid(), p_idempotency_key, ''
  )
  returning * into entry_row;

  perform public.ledger_write_audit(
    coach, 'create_package', 'package', package_row.id, null,
    jsonb_build_object(
      'client_id', p_client_id,
      'block_number', next_block,
      'capacity', p_capacity,
      'payment_timing', p_payment_timing,
      'agreed_price_minor', price
    )
  );

  return jsonb_build_object(
    'status', 'applied',
    'package_id', package_row.id,
    'entry_id', entry_row.id,
    'block_number', next_block,
    'remaining', public.ledger_client_remaining(coach, p_client_id)
  );
end;
$$;

create or replace function public.record_payment(
  p_client_id uuid,
  p_package_id uuid,
  p_idempotency_key uuid,
  p_paid_on date,
  p_amount_minor bigint default null,
  p_sessions integer default null,
  p_method text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  coach uuid;
  existing jsonb;
  client_row public.clients;
  package_row public.packages;
  amount bigint;
  paid bigint;
  due bigint;
  entry_row public.ledger_entries;
begin
  coach := public.ledger_require_coach();
  existing := public.ledger_existing_result(coach, p_idempotency_key);
  if existing is not null then
    return existing;
  end if;

  select * into client_row
  from public.clients
  where id = p_client_id
    and coach_id = coach;
  if not found then
    raise exception 'client not found';
  end if;
  if client_row.billing = 'non_billed' then
    raise exception 'non-billed clients have no payments';
  end if;

  select * into package_row
  from public.packages
  where id = p_package_id
    and client_id = p_client_id
    and coach_id = coach;
  if not found then
    raise exception 'package not found';
  end if;

  amount := p_amount_minor;
  if amount is null and p_sessions is not null and package_row.per_session_rate_minor is not null then
    if p_sessions < 1 then
      raise exception 'invalid session count';
    end if;
    amount := p_sessions * package_row.per_session_rate_minor;
  end if;
  if amount is null then
    select coalesce(sum(amount_minor), 0) into paid
    from public.ledger_entries
    where coach_id = coach
      and package_id = package_row.id
      and kind in ('payment', 'reversal');
    due := package_row.agreed_price_minor - paid;
    amount := due;
  end if;
  if amount is null or amount <= 0 then
    raise exception 'amount is required';
  end if;
  if p_paid_on is null then
    raise exception 'payment date is required';
  end if;

  insert into public.ledger_entries (
    coach_id, client_id, package_id, kind, session_delta, amount_minor, currency,
    paid_on, method, note, actor_profile_id, idempotency_key
  ) values (
    coach, p_client_id, package_row.id, 'payment', 0, amount, package_row.currency,
    p_paid_on, nullif(trim(coalesce(p_method, '')), ''), coalesce(p_note, ''),
    auth.uid(), p_idempotency_key
  )
  returning * into entry_row;

  perform public.ledger_write_audit(
    coach, 'record_payment', 'ledger_entry', entry_row.id, null,
    jsonb_build_object(
      'client_id', p_client_id,
      'package_id', package_row.id,
      'amount_minor', amount,
      'paid_on', p_paid_on
    )
  );

  return jsonb_build_object(
    'status', 'applied',
    'entry_id', entry_row.id,
    'package_id', package_row.id,
    'amount_minor', amount
  );
end;
$$;

create or replace function public.record_complimentary(
  p_client_id uuid,
  p_sessions integer,
  p_idempotency_key uuid,
  p_package_id uuid default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  coach uuid;
  existing jsonb;
  client_row public.clients;
  package_row public.packages;
  currency char(3);
  entry_row public.ledger_entries;
begin
  coach := public.ledger_require_coach();
  existing := public.ledger_existing_result(coach, p_idempotency_key);
  if existing is not null then
    return existing;
  end if;

  select * into client_row
  from public.clients
  where id = p_client_id
    and coach_id = coach;
  if not found then
    raise exception 'client not found';
  end if;
  if client_row.billing = 'non_billed' then
    raise exception 'non-billed clients have no packages';
  end if;
  if p_sessions is null or p_sessions < 1 or p_sessions > 99 then
    raise exception 'invalid session count';
  end if;

  if p_package_id is not null then
    select * into package_row
    from public.packages
    where id = p_package_id
      and client_id = p_client_id
      and coach_id = coach;
    if not found then
      raise exception 'package not found';
    end if;
  else
    select * into package_row
    from public.packages
    where client_id = p_client_id
      and coach_id = coach
    order by block_number desc
    limit 1;
  end if;

  if package_row.id is not null then
    currency := package_row.currency;
  else
    select default_currency into currency from public.coaches where id = coach;
  end if;

  insert into public.ledger_entries (
    coach_id, client_id, package_id, kind, session_delta, amount_minor, currency,
    note, actor_profile_id, idempotency_key
  ) values (
    coach, p_client_id, package_row.id, 'complimentary', p_sessions, 0, currency,
    coalesce(p_note, ''), auth.uid(), p_idempotency_key
  )
  returning * into entry_row;

  perform public.ledger_write_audit(
    coach, 'record_complimentary', 'ledger_entry', entry_row.id, p_note,
    jsonb_build_object('client_id', p_client_id, 'sessions', p_sessions)
  );

  return jsonb_build_object(
    'status', 'applied',
    'entry_id', entry_row.id,
    'remaining', public.ledger_client_remaining(coach, p_client_id)
  );
end;
$$;

create or replace function public.reverse_ledger_entry(
  p_entry_id uuid,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  coach uuid;
  existing jsonb;
  original public.ledger_entries;
  entry_row public.ledger_entries;
  reason text;
begin
  coach := public.ledger_require_coach();
  existing := public.ledger_existing_result(coach, p_idempotency_key);
  if existing is not null then
    return existing;
  end if;

  reason := nullif(trim(coalesce(p_reason, '')), '');
  if reason is null then
    raise exception 'reason is required';
  end if;

  select * into original
  from public.ledger_entries
  where id = p_entry_id
    and coach_id = coach;
  if not found then
    raise exception 'ledger entry not found';
  end if;
  if original.kind = 'reversal' then
    raise exception 'cannot reverse a reversal';
  end if;
  if exists (
    select 1 from public.ledger_entries
    where reversed_entry_id = original.id
      and kind = 'reversal'
  ) then
    raise exception 'entry already reversed';
  end if;

  insert into public.ledger_entries (
    coach_id, client_id, package_id, kind, session_delta, amount_minor, currency,
    session_id, attendance_event_id, reversed_entry_id, reason, actor_profile_id, idempotency_key
  ) values (
    coach, original.client_id, original.package_id, 'reversal',
    -original.session_delta, -original.amount_minor, original.currency,
    original.session_id, original.attendance_event_id, original.id, reason,
    auth.uid(), p_idempotency_key
  )
  returning * into entry_row;

  perform public.ledger_write_audit(
    coach, 'reverse_ledger_entry', 'ledger_entry', entry_row.id, reason,
    jsonb_build_object('reversed_entry_id', original.id, 'original_kind', original.kind)
  );

  return jsonb_build_object(
    'status', 'applied',
    'entry_id', entry_row.id,
    'reversed_entry_id', original.id,
    'remaining', public.ledger_client_remaining(coach, original.client_id)
  );
end;
$$;

-- Finish (#7) calls this once per client inside the Finish transaction.
-- Homework, cancellations, no-shows, absences, and non-billed clients skip consumption.
-- A coached attended session with no remaining sessions still records consumption
-- (package_id null) so attendance is not lost and the client shows as needing a block.
create or replace function public.consume_package_session(
  p_client_id uuid,
  p_session_id uuid,
  p_idempotency_key uuid,
  p_attendance text default 'attended',
  p_attendance_event_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  coach uuid;
  existing jsonb;
  client_row public.clients;
  session_row public.sessions;
  consumed public.ledger_entries;
  package_row public.packages;
  chosen_package public.packages;
  remaining integer;
  package_left integer;
  entry_row public.ledger_entries;
  skip_reason text;
  consume_currency char(3);
begin
  coach := public.ledger_require_coach();
  existing := public.ledger_existing_result(coach, p_idempotency_key);
  if existing is not null then
    return existing;
  end if;

  select * into client_row
  from public.clients
  where id = p_client_id
    and coach_id = coach
  for update;
  if not found then
    raise exception 'client not found';
  end if;

  select * into session_row
  from public.sessions
  where id = p_session_id
    and coach_id = coach;
  if not found then
    raise exception 'session not found';
  end if;

  if p_attendance is null or p_attendance not in ('attended', 'absent', 'cancelled', 'no_show') then
    raise exception 'invalid attendance';
  end if;

  skip_reason := null;
  if client_row.billing = 'non_billed' then
    skip_reason := 'non_billed';
  elsif session_row.session_type = 'homework' then
    skip_reason := 'homework';
  elsif p_attendance = 'cancelled' then
    skip_reason := 'cancelled';
  elsif p_attendance = 'no_show' then
    skip_reason := 'no_show';
  elsif p_attendance = 'absent' then
    skip_reason := 'absent';
  end if;

  if skip_reason is not null then
    return jsonb_build_object(
      'status', 'skipped',
      'reason', skip_reason,
      'remaining', public.ledger_client_remaining(coach, p_client_id)
    );
  end if;

  select * into consumed
  from public.ledger_entries
  where coach_id = coach
    and client_id = p_client_id
    and session_id = p_session_id
    and kind = 'session_consumed';
  if found then
    return jsonb_build_object(
      'status', 'duplicate',
      'entry_id', consumed.id,
      'package_id', consumed.package_id,
      'remaining', public.ledger_client_remaining(coach, p_client_id)
    );
  end if;

  remaining := public.ledger_client_remaining(coach, p_client_id);
  chosen_package := null;
  if remaining > 0 then
    for package_row in
      select *
      from public.packages
      where coach_id = coach
        and client_id = p_client_id
      order by block_number
    loop
      package_left := public.ledger_package_remaining(coach, package_row.id);
      if package_left > 0 then
        chosen_package := package_row;
        exit;
      end if;
    end loop;
  end if;

  if chosen_package.id is not null then
    consume_currency := chosen_package.currency;
  else
    select default_currency into consume_currency from public.coaches where id = coach;
  end if;

  insert into public.ledger_entries (
    coach_id, client_id, package_id, kind, session_delta, amount_minor, currency,
    session_id, attendance_event_id, actor_profile_id, idempotency_key
  ) values (
    coach,
    p_client_id,
    chosen_package.id,
    'session_consumed',
    -1,
    0,
    consume_currency,
    p_session_id,
    p_attendance_event_id,
    auth.uid(),
    p_idempotency_key
  )
  returning * into entry_row;

  perform public.ledger_write_audit(
    coach, 'consume_package_session', 'ledger_entry', entry_row.id, null,
    jsonb_build_object(
      'client_id', p_client_id,
      'session_id', p_session_id,
      'package_id', chosen_package.id,
      'attendance', p_attendance
    )
  );

  return jsonb_build_object(
    'status', 'consumed',
    'entry_id', entry_row.id,
    'package_id', chosen_package.id,
    'remaining', public.ledger_client_remaining(coach, p_client_id)
  );
end;
$$;

alter table public.packages enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.audit_events enable row level security;

revoke all on table public.packages from anon, authenticated, public;
revoke all on table public.ledger_entries from anon, authenticated, public;
revoke all on table public.audit_events from anon, authenticated, public;

grant select on table public.packages to authenticated;
grant select on table public.ledger_entries to authenticated;
grant select on table public.audit_events to authenticated;

create policy packages_select_own
on public.packages
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy ledger_entries_select_own
on public.ledger_entries
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

create policy audit_events_select_own
on public.audit_events
for select
to authenticated
using (coach_id = (select public.current_coach_id()));

revoke all on function public.reject_append_only_mutation() from public, anon, authenticated;
revoke all on function public.ledger_require_coach() from public, anon, authenticated;
revoke all on function public.ledger_existing_result(uuid, uuid) from public, anon, authenticated;
revoke all on function public.ledger_write_audit(uuid, text, text, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.ledger_client_remaining(uuid, uuid) from public, anon, authenticated;
revoke all on function public.ledger_package_remaining(uuid, uuid) from public, anon, authenticated;

revoke all on function public.create_package(uuid, integer, text, uuid, bigint, bigint, text) from public, anon;
revoke all on function public.record_payment(uuid, uuid, uuid, date, bigint, integer, text, text) from public, anon;
revoke all on function public.record_complimentary(uuid, integer, uuid, uuid, text) from public, anon;
revoke all on function public.reverse_ledger_entry(uuid, text, uuid) from public, anon;
revoke all on function public.consume_package_session(uuid, uuid, uuid, text, uuid) from public, anon;

grant execute on function public.create_package(uuid, integer, text, uuid, bigint, bigint, text) to authenticated;
grant execute on function public.record_payment(uuid, uuid, uuid, date, bigint, integer, text, text) to authenticated;
grant execute on function public.record_complimentary(uuid, integer, uuid, uuid, text) to authenticated;
grant execute on function public.reverse_ledger_entry(uuid, text, uuid) to authenticated;
grant execute on function public.consume_package_session(uuid, uuid, uuid, text, uuid) to authenticated;
