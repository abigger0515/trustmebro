begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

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
  id, coach_id, movement_id, name_en, name_zh, pattern, load_type, tags
) values
  (
    'aaaaaaaa-2222-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'SYN-A-SQ', 'Coach A squat', '教練A蹲', 'lower_push', 'kg', array['loaded hip hinge']
  ),
  (
    'aaaaaaaa-2222-0000-0000-000000000002',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'SYN-A-GB', 'Coach A goblet squat', '教練A高腳杯蹲', 'lower_push', 'kg', '{}'
  ),
  (
    'bbbbbbbb-2222-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'SYN-B-SQ', 'Coach B squat', '教練B蹲', 'lower_push', 'kg', '{}'
  );

insert into public.client_contraindications (
  id, coach_id, client_id, tag, description, substitute_movement_id
) values
  (
    'aaaaaaaa-3333-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-1111-0000-0000-000000000001',
    'loaded hip hinge',
    'No loaded hip hinges',
    'aaaaaaaa-2222-0000-0000-000000000002'
  ),
  (
    'bbbbbbbb-3333-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'bbbbbbbb-1111-0000-0000-000000000002',
    'overhead',
    'No overhead work',
    null
  );

insert into public.sessions (
  id, coach_id, performed_on, session_type, status, duration_minutes
) values
  (
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2026-12-20',
    'one_to_one',
    'planned',
    60
  ),
  (
    'bbbbbbbb-4444-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    '2026-12-21',
    'homework',
    'planned',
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
    3
  ),
  (
    'bbbbbbbb-6666-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'bbbbbbbb-4444-0000-0000-000000000002',
    1,
    'lower_push',
    'bbbbbbbb-2222-0000-0000-000000000002',
    3
  );

insert into public.participant_slots (
  id, coach_id, session_id, participant_id, slot_id, movement_id, contraindication_decision
) values
  (
    'aaaaaaaa-7777-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-5555-0000-0000-000000000001',
    'aaaaaaaa-6666-0000-0000-000000000001',
    'aaaaaaaa-2222-0000-0000-000000000002',
    'substituted'
  ),
  (
    'bbbbbbbb-7777-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'bbbbbbbb-4444-0000-0000-000000000002',
    'bbbbbbbb-5555-0000-0000-000000000002',
    'bbbbbbbb-6666-0000-0000-000000000002',
    null,
    'none'
  );

insert into public.set_logs (
  coach_id, client_id, movement_id, performed_on, set_number, load_type, load_kg, reps
) values
  (
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-1111-0000-0000-000000000001',
    'aaaaaaaa-2222-0000-0000-000000000002',
    '2026-12-18',
    3,
    'kg',
    24,
    8
  ),
  (
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-1111-0000-0000-000000000003',
    'aaaaaaaa-2222-0000-0000-000000000002',
    '2026-12-19',
    3,
    'kg',
    32,
    6
  ),
  (
    'bbbbbbbb-0000-0000-0000-000000000002',
    'bbbbbbbb-1111-0000-0000-000000000002',
    'bbbbbbbb-2222-0000-0000-000000000002',
    '2026-12-19',
    3,
    'kg',
    50,
    5
  );

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);
set local role authenticated;

select results_eq(
  $$ select description from public.client_contraindications order by description $$,
  $$ values ('No loaded hip hinges') $$,
  'coach A sees only their own contraindications'
);

select is_empty(
  $$ select id from public.client_contraindications where description = 'No overhead work' $$,
  'coach A cannot read coach B contraindications'
);

select throws_ok(
  $$
    insert into public.client_contraindications (coach_id, client_id, tag, description)
    values (
      'bbbbbbbb-0000-0000-0000-000000000002',
      'bbbbbbbb-1111-0000-0000-000000000002',
      'hinge',
      'Stolen rule'
    )
  $$,
  '42501',
  null,
  'coach A cannot insert a contraindication into coach B workspace'
);

select lives_ok(
  $$
    insert into public.client_contraindications (
      coach_id, client_id, movement_id, description
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-1111-0000-0000-000000000001',
      'aaaaaaaa-2222-0000-0000-000000000001',
      'No back squats'
    )
  $$,
  'coach A can create a contraindication for their own client'
);

select results_eq(
  $$
    update public.client_contraindications
    set description = 'No loaded hinges'
    where id = 'aaaaaaaa-3333-0000-0000-000000000001'
    returning description
  $$,
  $$ values ('No loaded hinges') $$,
  'coach A can edit their own contraindication'
);

select is_empty(
  $$
    update public.client_contraindications
    set description = 'Hacked'
    where id = 'bbbbbbbb-3333-0000-0000-000000000002'
    returning id
  $$,
  'coach A cannot edit coach B contraindications'
);

select results_eq(
  $$ select performed_on::text from public.sessions order by performed_on $$,
  $$ values ('2026-12-20') $$,
  'coach A sees only their own sessions'
);

select is_empty(
  $$ select id from public.sessions where id = 'bbbbbbbb-4444-0000-0000-000000000002' $$,
  'coach A cannot read coach B sessions'
);

select results_eq(
  $$ select movement_id::text from public.participant_slots $$,
  $$ values ('aaaaaaaa-2222-0000-0000-000000000002') $$,
  'coach A sees only their own participant substitutions'
);

select results_eq(
  $$
    select load_kg::text
    from public.set_logs
    where client_id = 'aaaaaaaa-1111-0000-0000-000000000001'
  $$,
  $$ values ('24.00') $$,
  'coach A can read their client set logs'
);

select is_empty(
  $$ select id from public.set_logs where load_kg = 50 $$,
  'coach A cannot read coach B set logs'
);

select throws_ok(
  $$
    insert into public.sessions (coach_id, performed_on, session_type)
    values ('bbbbbbbb-0000-0000-0000-000000000002', '2026-12-22', 'one_to_one')
  $$,
  '42501',
  null,
  'coach A cannot create a session in coach B workspace'
);

select results_eq(
  $$ select plan_state from public.sessions where id = 'aaaaaaaa-4444-0000-0000-000000000001' $$,
  $$ values ('draft') $$,
  'new sessions start as drafts'
);

select results_eq(
  $$
    update public.sessions
    set plan_state = 'confirmed'
    where id = 'aaaaaaaa-4444-0000-0000-000000000001'
    returning plan_state
  $$,
  $$ values ('confirmed') $$,
  'coach A can confirm their own draft'
);

select throws_ok(
  $$
    update public.sessions
    set created_by_kind = 'agent'
    where id = 'aaaaaaaa-4444-0000-0000-000000000001'
  $$,
  'P0001',
  'created_by_kind cannot be changed',
  'created_by_kind cannot be changed after insert'
);

select throws_ok(
  $$
    insert into public.sessions (
      coach_id, performed_on, session_type, plan_state, created_by_kind
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      '2026-12-23',
      'one_to_one',
      'confirmed',
      'agent'
    )
  $$,
  'P0001',
  'agent-created sessions must start as drafts',
  'an agent cannot insert a confirmed session'
);

select lives_ok(
  $$
    insert into public.sessions (
      coach_id, performed_on, session_type, plan_state, created_by_kind
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      '2026-12-23',
      'one_to_one',
      'draft',
      'agent'
    )
  $$,
  'an agent can insert a draft session for the owning coach'
);

select is_empty(
  $$
    update public.sessions
    set plan_state = 'confirmed'
    where id = 'bbbbbbbb-4444-0000-0000-000000000002'
    returning id
  $$,
  'coach A cannot confirm coach B sessions'
);

select throws_ok(
  $$
    insert into public.session_participants (coach_id, session_id, client_id)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000001',
      'bbbbbbbb-1111-0000-0000-000000000002'
    )
  $$,
  '23503',
  null,
  'a session cannot include another coach''s client'
);

select lives_ok(
  $$
    delete from public.client_contraindications
    where description = 'No back squats'
  $$,
  'coach A can delete their own contraindication'
);

select is_empty(
  $$
    delete from public.client_contraindications
    where id = 'bbbbbbbb-3333-0000-0000-000000000002'
    returning id
  $$,
  'coach A cannot delete coach B contraindications'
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

select results_eq(
  $$ select description from public.client_contraindications order by description $$,
  $$ values ('No overhead work') $$,
  'coach B sees only their own contraindications'
);

select is_empty(
  $$ select id from public.client_contraindications where coach_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'coach B cannot read coach A contraindications'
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
  $$ select id from public.client_contraindications $$,
  'a user without coach access cannot read contraindications'
);

select is_empty(
  $$ select id from public.sessions $$,
  'a user without coach access cannot read sessions'
);

select is_empty(
  $$ select id from public.set_logs $$,
  'a user without coach access cannot read set logs'
);

select throws_ok(
  $$
    insert into public.client_contraindications (coach_id, client_id, tag, description)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-1111-0000-0000-000000000001',
      'hinge',
      'Visitor rule'
    )
  $$,
  '42501',
  null,
  'a user without coach access cannot create contraindications'
);

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select id from public.client_contraindications $$,
  '42501',
  null,
  'anonymous users cannot read contraindications'
);

select throws_ok(
  $$ select id from public.sessions $$,
  '42501',
  null,
  'anonymous users cannot read sessions'
);

select throws_ok(
  $$ select id from public.set_logs $$,
  '42501',
  null,
  'anonymous users cannot read set logs'
);

reset role;

select * from finish();
rollback;
