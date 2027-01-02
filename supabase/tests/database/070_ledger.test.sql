begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'authenticated', 'authenticated', 'coach-a@example.test',
    crypt('password', gen_salt('bf')), timezone('utc', now()),
    '{"provider":"email","providers":["email"]}', '{}',
    timezone('utc', now()), timezone('utc', now()), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'authenticated', 'authenticated', 'coach-b@example.test',
    crypt('password', gen_salt('bf')), timezone('utc', now()),
    '{"provider":"email","providers":["email"]}', '{}',
    timezone('utc', now()), timezone('utc', now()), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'cccccccc-cccc-cccc-cccc-cccccccccccc',
    'authenticated', 'authenticated', 'visitor@example.test',
    crypt('password', gen_salt('bf')), timezone('utc', now()),
    '{"provider":"email","providers":["email"]}', '{}',
    timezone('utc', now()), timezone('utc', now()), '', '', '', ''
  );

insert into public.profiles (id, display_name) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Coach A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Coach B'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Visitor');

insert into public.coaches (id, profile_id, display_name, default_currency) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Coach A', 'TWD'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Coach B', 'USD');

insert into public.clients (id, coach_id, display_name, status, billing) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Athlete #1', 'active', 'billed'),
  ('aaaaaaaa-1111-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'Athlete #3', 'active', 'billed'),
  ('aaaaaaaa-1111-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'Friend', 'active', 'non_billed'),
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'Athlete #2', 'active', 'billed');

insert into public.sessions (
  id, coach_id, performed_on, session_type, status, plan_state, duration_minutes
) values
  (
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2026-12-30', 'one_to_one', 'in_progress', 'confirmed', 60
  ),
  (
    'aaaaaaaa-4444-0000-0000-000000000002',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2026-12-30', 'homework', 'planned', 'confirmed', 60
  ),
  (
    'aaaaaaaa-4444-0000-0000-000000000003',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2026-12-31', 'group', 'in_progress', 'confirmed', 60
  ),
  (
    'aaaaaaaa-4444-0000-0000-000000000004',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2027-01-01', 'one_to_one', 'in_progress', 'confirmed', 60
  ),
  (
    'aaaaaaaa-4444-0000-0000-000000000005',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2027-01-02', 'one_to_one', 'in_progress', 'confirmed', 60
  ),
  (
    'bbbbbbbb-4444-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    '2026-12-30', 'one_to_one', 'in_progress', 'confirmed', 60
  );

select ok(
  (
    select prosecdef and proconfig @> array['search_path=public']
    from pg_proc
    where oid = 'public.consume_package_session(uuid,uuid,uuid,text,uuid)'::regprocedure
  ),
  'consume_package_session is security definer with a fixed search_path'
);

select ok(
  (
    select prosecdef and proconfig @> array['search_path=public']
    from pg_proc
    where oid = 'public.create_package(uuid,integer,text,uuid,bigint,bigint,text)'::regprocedure
  ),
  'create_package is security definer with a fixed search_path'
);

-- Coach A writes through the ledger functions.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);
set local role authenticated;

select lives_ok(
  $$
    select public.create_package(
      'aaaaaaaa-1111-0000-0000-000000000001',
      8, 'prepaid',
      'aaaaaaaa-aaaa-0000-0000-000000000001',
      8000, 1000, 'TWD'
    )
  $$,
  'coach A can create a prepaid block'
);

select results_eq(
  $$
    select coalesce(sum(session_delta), 0)::integer
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (8) $$,
  'coach A sees the credited sessions on the ledger'
);

select lives_ok(
  $$
    select public.record_payment(
      'aaaaaaaa-1111-0000-0000-000000000001',
      (select id from public.packages where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'),
      'aaaaaaaa-aaaa-0000-0000-000000000002',
      '2026-12-30',
      null, 8, 'transfer', 'block 1'
    )
  $$,
  'blank amount defaults to sessions times the block rate'
);

select results_eq(
  $$
    select amount_minor
    from public.ledger_entries
    where kind = 'payment'
      and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (8000::bigint) $$,
  'defaulted payment stores sessions times rate'
);

select lives_ok(
  $$
    select public.record_payment(
      'aaaaaaaa-1111-0000-0000-000000000001',
      (select id from public.packages where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'),
      'aaaaaaaa-aaaa-0000-0000-000000000002',
      '2026-12-30',
      1, null, null, 'retry'
    )
  $$,
  'retrying the same payment idempotency key succeeds'
);

select results_eq(
  $$
    select count(*)::integer
    from public.ledger_entries
    where kind = 'payment'
      and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (1) $$,
  'submitting the same payment twice creates only one payment'
);

select lives_ok(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'aaaaaaaa-aaaa-0000-0000-000000000003',
      'attended',
      null
    )
  $$,
  'an attended coached session consumes one package session'
);

select results_eq(
  $$
    select coalesce(sum(session_delta), 0)::integer
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (7) $$,
  'consumption decreases remaining sessions'
);

select results_eq(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'aaaaaaaa-aaaa-0000-0000-000000000003',
      'attended',
      null
    ) ->> 'status'
  $$,
  $$ values ('duplicate') $$,
  'retrying consume with the same key is a duplicate'
);

select results_eq(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'aaaaaaaa-aaaa-0000-0000-000000000099',
      'attended',
      null
    ) ->> 'status'
  $$,
  $$ values ('duplicate') $$,
  'the same session and client cannot consume twice'
);

select results_eq(
  $$
    select count(*)::integer
    from public.ledger_entries
    where kind = 'session_consumed'
      and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (1) $$,
  'duplicate consume does not insert a second consumption'
);

select results_eq(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000002',
      'aaaaaaaa-aaaa-0000-0000-000000000004',
      'attended',
      null
    ) ->> 'reason'
  $$,
  $$ values ('homework') $$,
  'homework sessions do not consume package sessions'
);

select results_eq(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000003',
      'aaaaaaaa-aaaa-0000-0000-000000000005',
      'cancelled',
      null
    ) ->> 'reason'
  $$,
  $$ values ('cancelled') $$,
  'cancellations do not consume package sessions'
);

select results_eq(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000003',
      'aaaaaaaa-aaaa-0000-0000-000000000006',
      'no_show',
      null
    ) ->> 'reason'
  $$,
  $$ values ('no_show') $$,
  'no-shows do not consume package sessions'
);

select results_eq(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000003',
      'aaaaaaaa-aaaa-0000-0000-000000000007',
      'absent',
      null
    ) ->> 'reason'
  $$,
  $$ values ('absent') $$,
  'absent athletes do not consume package sessions'
);

select results_eq(
  $$
    select coalesce(sum(session_delta), 0)::integer
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (7) $$,
  'skipped sessions leave the remaining balance unchanged'
);

select lives_ok(
  $$
    select public.record_complimentary(
      'aaaaaaaa-1111-0000-0000-000000000001',
      2,
      'aaaaaaaa-aaaa-0000-0000-000000000008',
      (select id from public.packages where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'),
      'gift'
    )
  $$,
  'coach A can record complimentary sessions'
);

select results_eq(
  $$
    select coalesce(sum(session_delta), 0)::integer
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (9) $$,
  'complimentary credits increase remaining sessions'
);

select results_eq(
  $$
    select coalesce(sum(amount_minor), 0)::bigint
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (8000::bigint) $$,
  'complimentary credits do not increase money received'
);

select throws_ok(
  $$
    select public.reverse_ledger_entry(
      (select id from public.ledger_entries where kind = 'payment' and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'),
      '   ',
      'aaaaaaaa-aaaa-0000-0000-000000000009'
    )
  $$,
  'P0001',
  'reason is required',
  'a correction requires a reason'
);

select lives_ok(
  $$
    select public.reverse_ledger_entry(
      (select id from public.ledger_entries where kind = 'payment' and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'),
      'Wrong amount',
      'aaaaaaaa-aaaa-0000-0000-000000000010'
    )
  $$,
  'a correction appends a reversing entry'
);

select results_eq(
  $$
    select coalesce(sum(amount_minor), 0)::bigint
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values (0::bigint) $$,
  'reversing a payment restores money received to the prior balance'
);

select results_eq(
  $$
    select reason
    from public.ledger_entries
    where kind = 'reversal'
      and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values ('Wrong amount') $$,
  'the reversing entry stores the reason'
);

select results_eq(
  $$
    select actor_profile_id
    from public.ledger_entries
    where kind = 'reversal'
      and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid) $$,
  'the reversing entry records the actor'
);

select throws_ok(
  $$
    select public.reverse_ledger_entry(
      (select id from public.ledger_entries where kind = 'payment' and client_id = 'aaaaaaaa-1111-0000-0000-000000000001'),
      'Again',
      'aaaaaaaa-aaaa-0000-0000-000000000011'
    )
  $$,
  'P0001',
  'entry already reversed',
  'an entry can be reversed only once'
);

select throws_ok(
  $$
    update public.ledger_entries set note = 'edited' where kind = 'session_credit'
  $$,
  '42501',
  null,
  'authenticated cannot update ledger entries'
);

select throws_ok(
  $$
    delete from public.ledger_entries where kind = 'session_credit'
  $$,
  '42501',
  null,
  'authenticated cannot delete ledger entries'
);

select throws_ok(
  $$
    insert into public.ledger_entries (
      coach_id, client_id, kind, session_delta, amount_minor, currency,
      actor_profile_id, idempotency_key
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-1111-0000-0000-000000000001',
      'payment', 0, 100, 'TWD',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'aaaaaaaa-aaaa-0000-0000-000000000012'
    )
  $$,
  '42501',
  null,
  'authenticated cannot insert ledger entries directly'
);

select throws_ok(
  $$
    select public.create_package(
      'aaaaaaaa-1111-0000-0000-000000000004',
      8, 'prepaid',
      'aaaaaaaa-aaaa-0000-0000-000000000013',
      8000, 1000, 'TWD'
    )
  $$,
  'P0001',
  'non-billed clients have no packages',
  'non-billed clients cannot receive a block'
);

select results_eq(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000004',
      'aaaaaaaa-4444-0000-0000-000000000004',
      'aaaaaaaa-aaaa-0000-0000-000000000014',
      'attended',
      null
    ) ->> 'reason'
  $$,
  $$ values ('non_billed') $$,
  'non-billed clients do not consume package sessions'
);

-- Unpaid sessions before payment, then consume past zero.
select lives_ok(
  $$
    select public.create_package(
      'aaaaaaaa-1111-0000-0000-000000000003',
      1, 'postpaid',
      'aaaaaaaa-aaaa-0000-0000-000000000015',
      1000, 1000, 'TWD'
    )
  $$,
  'coach A can create a postpaid block'
);

select lives_ok(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000003',
      'aaaaaaaa-4444-0000-0000-000000000005',
      'aaaaaaaa-aaaa-0000-0000-000000000016',
      'attended',
      null
    )
  $$,
  'a postpaid client can train before paying'
);

select results_eq(
  $$
    select coalesce(sum(amount_minor), 0)::bigint
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000003'
  $$,
  $$ values (0::bigint) $$,
  'sessions taken before payment leave money received at zero'
);

select results_eq(
  $$
    select coalesce(sum(session_delta), 0)::integer
    from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000003'
  $$,
  $$ values (0) $$,
  'using the last postpaid session leaves zero remaining'
);

reset role;

select throws_ok(
  $$
    update public.ledger_entries
    set note = 'tamper'
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  'P0001',
  'ledger_entries is append-only',
  'database triggers reject updates even for the table owner'
);

select throws_ok(
  $$
    delete from public.ledger_entries
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  'P0001',
  'ledger_entries is append-only',
  'database triggers reject deletes even for the table owner'
);

select throws_ok(
  $$
    update public.packages
    set capacity = 99
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  'P0001',
  'packages is append-only',
  'package terms cannot be edited after insert'
);

select throws_ok(
  $$
    update public.audit_events set reason = 'tamper'
  $$,
  'P0001',
  'audit_events is append-only',
  'audit events cannot be updated'
);

-- Coach B isolation.
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}',
  true
);
set local role authenticated;

select is_empty(
  $$ select id from public.ledger_entries $$,
  'coach B cannot read coach A ledger entries'
);

select is_empty(
  $$ select id from public.packages $$,
  'coach B cannot read coach A packages'
);

select is_empty(
  $$ select id from public.audit_events $$,
  'coach B cannot read coach A audit events'
);

select throws_ok(
  $$
    select public.create_package(
      'aaaaaaaa-1111-0000-0000-000000000001',
      8, 'prepaid',
      'bbbbbbbb-aaaa-0000-0000-000000000001',
      8000, 1000, 'USD'
    )
  $$,
  'P0001',
  'client not found',
  'coach B cannot create a package for coach A client'
);

select throws_ok(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'bbbbbbbb-aaaa-0000-0000-000000000002',
      'attended',
      null
    )
  $$,
  'P0001',
  'client not found',
  'coach B cannot consume a session for coach A client'
);

select lives_ok(
  $$
    select public.create_package(
      'bbbbbbbb-1111-0000-0000-000000000002',
      4, 'prepaid',
      'bbbbbbbb-aaaa-0000-0000-000000000003',
      null, 50, 'USD'
    )
  $$,
  'coach B can create a package in their own workspace'
);

select results_eq(
  $$ select count(*)::integer from public.packages $$,
  $$ values (1) $$,
  'coach B sees only their own packages'
);

reset role;

-- Visitor with no coach workspace.
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}',
  true
);
set local role authenticated;

select is_empty(
  $$ select id from public.ledger_entries $$,
  'a user without coach access cannot read ledger entries'
);

select throws_ok(
  $$
    select public.create_package(
      'aaaaaaaa-1111-0000-0000-000000000001',
      8, 'prepaid',
      'cccccccc-aaaa-0000-0000-000000000001',
      8000, 1000, 'TWD'
    )
  $$,
  'P0001',
  'no coach workspace',
  'a user without coach access cannot create packages'
);

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select id from public.ledger_entries $$,
  '42501',
  null,
  'anonymous users cannot read ledger entries'
);

select throws_ok(
  $$
    select public.consume_package_session(
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'dddddddd-aaaa-0000-0000-000000000001',
      'attended',
      null
    )
  $$,
  '42501',
  null,
  'anonymous users cannot consume package sessions'
);

reset role;

select results_eq(
  $$
    select count(*)::integer
    from public.audit_events
    where coach_id = 'aaaaaaaa-0000-0000-0000-000000000001'
      and action = 'reverse_ledger_entry'
  $$,
  $$ values (1) $$,
  'corrections write an audit event'
);

select ok(
  (
    select count(*) = 0
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in ('packages', 'ledger_entries', 'audit_events')
      and grantee = 'authenticated'
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
  ),
  'authenticated has no insert, update, or delete grant on ledger tables'
);

select * from finish();
rollback;
