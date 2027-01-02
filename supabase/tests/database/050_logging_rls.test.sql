begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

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

insert into public.clients (id, coach_id, display_name, status) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Athlete #1', 'active'),
  ('aaaaaaaa-1111-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'Athlete #3', 'active'),
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'Athlete #2', 'active');

insert into public.movements (
  id, coach_id, movement_id, name_en, name_zh, pattern, load_type
) values
  (
    'aaaaaaaa-2222-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'SYN-A-SQ', 'Coach A squat', '教練A蹲', 'lower_push', 'kg'
  ),
  (
    'aaaaaaaa-2222-0000-0000-000000000002',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'SYN-A-GB', 'Coach A goblet squat', '教練A高腳杯蹲', 'lower_push', 'kg'
  ),
  (
    'bbbbbbbb-2222-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'SYN-B-SQ', 'Coach B squat', '教練B蹲', 'lower_push', 'kg'
  );

insert into public.sessions (
  id, coach_id, performed_on, session_type, status, plan_state, duration_minutes
) values
  (
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2026-12-30',
    'group',
    'planned',
    'confirmed',
    60
  ),
  (
    'bbbbbbbb-4444-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    '2026-12-30',
    'one_to_one',
    'planned',
    'confirmed',
    60
  );

insert into public.session_participants (id, coach_id, session_id, client_id) values
  (
    'aaaaaaaa-5555-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-1111-0000-0000-000000000001'
  ),
  (
    'aaaaaaaa-5555-0000-0000-000000000003',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-1111-0000-0000-000000000003'
  ),
  (
    'bbbbbbbb-5555-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'bbbbbbbb-4444-0000-0000-000000000002',
    'bbbbbbbb-1111-0000-0000-000000000002'
  );

insert into public.session_slots (
  id, coach_id, session_id, position, pattern, movement_id, set_count
) values
  (
    'aaaaaaaa-6666-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-4444-0000-0000-000000000001',
    1,
    'lower_push',
    'aaaaaaaa-2222-0000-0000-000000000001',
    2
  ),
  (
    'bbbbbbbb-6666-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'bbbbbbbb-4444-0000-0000-000000000002',
    1,
    'lower_push',
    'bbbbbbbb-2222-0000-0000-000000000002',
    2
  );

insert into public.planned_sets (
  coach_id, session_id, participant_id, slot_id, set_number, load_kg, reps
) values
  (
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-5555-0000-0000-000000000001',
    'aaaaaaaa-6666-0000-0000-000000000001',
    1, 60, 5
  );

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
    select public.apply_logging_operation(
      'aaaaaaaa-9999-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'upsert_set',
      jsonb_build_object(
        'participant_id', 'aaaaaaaa-5555-0000-0000-000000000001',
        'slot_id', 'aaaaaaaa-6666-0000-0000-000000000001',
        'set_number', 1,
        'movement_id', 'aaaaaaaa-2222-0000-0000-000000000001',
        'load_type', 'kg',
        'load_kg', 60,
        'reps', 5,
        'completed', true,
        'author_kind', 'coach'
      ),
      0
    )
  $$,
  'coach A can log a set on a confirmed session'
);

select results_eq(
  $$ select version, completed, load_kg from public.set_drafts $$,
  $$ values (1, true, 60::numeric) $$,
  'the logged set is stored separately from the plan'
);

select results_eq(
  $$ select load_kg from public.planned_sets $$,
  $$ values (60::numeric) $$,
  'logging a set does not change the planned load'
);

select is(
  (
    public.apply_logging_operation(
      'aaaaaaaa-9999-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'upsert_set',
      jsonb_build_object(
        'participant_id', 'aaaaaaaa-5555-0000-0000-000000000001',
        'slot_id', 'aaaaaaaa-6666-0000-0000-000000000001',
        'set_number', 1,
        'movement_id', 'aaaaaaaa-2222-0000-0000-000000000001',
        'load_type', 'kg',
        'load_kg', 80,
        'reps', 3,
        'completed', true,
        'author_kind', 'coach'
      ),
      0
    ) ->> 'status'
  ),
  'applied',
  'repeating the same idempotency key returns the original result'
);

select results_eq(
  $$ select version, load_kg from public.set_drafts $$,
  $$ values (1, 60::numeric) $$,
  'a repeated operation does not apply twice'
);

select is(
  (
    public.apply_logging_operation(
      'aaaaaaaa-9999-0000-0000-000000000002',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'upsert_set',
      jsonb_build_object(
        'participant_id', 'aaaaaaaa-5555-0000-0000-000000000001',
        'slot_id', 'aaaaaaaa-6666-0000-0000-000000000001',
        'set_number', 1,
        'movement_id', 'aaaaaaaa-2222-0000-0000-000000000001',
        'load_type', 'kg',
        'load_kg', 70,
        'reps', 4,
        'completed', true,
        'author_kind', 'coach'
      ),
      0
    ) ->> 'status'
  ),
  'conflict',
  'a stale edit of the same set creates a conflict'
);

select results_eq(
  $$ select load_kg from public.set_drafts $$,
  $$ values (60::numeric) $$,
  'a conflict keeps the current set values'
);

select results_eq(
  $$
    select (current_payload ->> 'load_kg')::numeric, (incoming_payload ->> 'load_kg')::numeric
    from public.set_draft_conflicts
    where status = 'open'
  $$,
  $$ values (60::numeric, 70::numeric) $$,
  'both conflicting versions are retained'
);

select lives_ok(
  $$
    select public.apply_logging_operation(
      'aaaaaaaa-9999-0000-0000-000000000003',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'upsert_set',
      jsonb_build_object(
        'participant_id', 'aaaaaaaa-5555-0000-0000-000000000001',
        'slot_id', 'aaaaaaaa-6666-0000-0000-000000000001',
        'set_number', 2,
        'movement_id', 'aaaaaaaa-2222-0000-0000-000000000001',
        'load_type', 'kg',
        'load_kg', 62.5,
        'reps', 5,
        'completed', true,
        'author_kind', 'coach'
      ),
      0
    )
  $$,
  'editing a different set does not conflict'
);

select lives_ok(
  $$
    select public.apply_logging_operation(
      'aaaaaaaa-9999-0000-0000-000000000004',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'swap_movement',
      jsonb_build_object(
        'participant_id', 'aaaaaaaa-5555-0000-0000-000000000001',
        'slot_id', 'aaaaaaaa-6666-0000-0000-000000000001',
        'movement_id', 'aaaaaaaa-2222-0000-0000-000000000002',
        'author_kind', 'coach'
      ),
      0
    )
  $$,
  'coach A can swap a movement during logging'
);

select results_eq(
  $$ select movement_id from public.session_slots $$,
  $$ values ('aaaaaaaa-2222-0000-0000-000000000001'::uuid) $$,
  'a mid-session swap does not edit the planned slot movement'
);

select throws_ok(
  $$
    insert into public.set_drafts (
      coach_id, session_id, participant_id, client_id, slot_id, set_number, movement_id, load_type
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'aaaaaaaa-5555-0000-0000-000000000001',
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-6666-0000-0000-000000000001',
      3,
      'aaaaaaaa-2222-0000-0000-000000000001',
      'kg'
    )
  $$,
  '42501',
  null,
  'direct inserts into set drafts are denied'
);

reset role;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}',
  true
);
set local role authenticated;

select is_empty(
  $$ select id from public.set_drafts $$,
  'coach B cannot read coach A set drafts'
);

select throws_ok(
  $$
    select public.apply_logging_operation(
      'bbbbbbbb-9999-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'upsert_set',
      jsonb_build_object(
        'participant_id', 'aaaaaaaa-5555-0000-0000-000000000001',
        'slot_id', 'aaaaaaaa-6666-0000-0000-000000000001',
        'set_number', 1,
        'movement_id', 'aaaaaaaa-2222-0000-0000-000000000001',
        'load_kg', 10,
        'completed', true
      ),
      0
    )
  $$,
  'P0001',
  'session not found',
  'coach B cannot log a set on coach A session'
);

reset role;
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}',
  true
);
set local role authenticated;

select is_empty(
  $$ select id from public.set_drafts $$,
  'a user without coach access cannot read set drafts'
);

select throws_ok(
  $$
    select public.apply_logging_operation(
      'cccccccc-9999-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'start_session',
      '{}'::jsonb,
      0
    )
  $$,
  'P0001',
  'no coach workspace',
  'a user without coach access cannot apply logging operations'
);

reset role;
select ok(
  (
    select prosecdef and proconfig @> array['search_path=public']
    from pg_proc
    where oid = 'public.apply_logging_operation(uuid,uuid,text,jsonb,integer)'::regprocedure
  ),
  'apply_logging_operation is security definer with a fixed search_path'
);

select * from finish();
rollback;
