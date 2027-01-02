begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

select is(
  (select count(*)::integer from public.default_movements),
  171,
  'fresh database has 171 default movements'
);

select is(
  (select load_type from public.default_movements where name_en = 'Push-up'),
  'BW',
  'bodyweight defaults use BW load type'
);

select is(
  (select load_type from public.default_movements where name_en = 'Band Row'),
  'band',
  'band defaults use band load type'
);

select is(
  (select load_type from public.default_movements where name_en = 'Barbell Back Squat'),
  'kg',
  'loaded defaults use kg load type'
);

select ok(
  exists (
    select 1
    from public.default_movements
    where name_en = 'Barbell Back Squat'
      and '低槓' = any (aliases)
  ),
  'Barbell Back Squat stores the 低槓 alias'
);

select ok(
  exists (
    select 1
    from public.default_movements
    where name_en = 'Trap Bar Deadlift'
      and 'Hex Bar Deadlift' = any (aliases)
  ),
  'Trap Bar Deadlift stores the Hex Bar Deadlift alias'
);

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

insert into public.movements (
  id, coach_id, movement_id, name_en, name_zh, pattern, load_type
) values
  (
    'aaaaaaaa-2222-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'SYN-A1', 'Coach A squat', '教練A蹲', 'lower_push', 'kg'
  ),
  (
    'bbbbbbbb-2222-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'SYN-B1', 'Coach B squat', '教練B蹲', 'lower_push', 'kg'
  );

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);
set local role authenticated;

select is(
  (select count(*)::integer from public.default_movements),
  171,
  'coach A can read the shared default library'
);

select throws_ok(
  $$
    insert into public.default_movements (
      id, movement_id, name_en, pattern, load_type
    ) values (
      gen_random_uuid(), 'def_hack', 'Hack', 'core', 'kg'
    )
  $$,
  '42501',
  null,
  'coach A cannot insert a default movement'
);

select throws_ok(
  $$
    update public.default_movements
    set name_en = 'Renamed squat'
    where name_en = 'Barbell Back Squat'
  $$,
  '42501',
  null,
  'coach A cannot rename a default movement'
);

select throws_ok(
  $$ delete from public.default_movements where name_en = 'Barbell Back Squat' $$,
  '42501',
  null,
  'coach A cannot delete a default movement'
);

select lives_ok(
  $$
    insert into public.hidden_default_movements (coach_id, default_movement_id)
    select 'aaaaaaaa-0000-0000-0000-000000000001', id
    from public.default_movements
    where name_en = 'Barbell Back Squat'
  $$,
  'coach A can hide a default movement'
);

select is(
  (select count(*)::integer from public.hidden_default_movements),
  1,
  'coach A sees their own hide row'
);

select throws_ok(
  $$
    insert into public.hidden_default_movements (coach_id, default_movement_id)
    select 'bbbbbbbb-0000-0000-0000-000000000002', id
    from public.default_movements
    where name_en = 'Barbell Front Squat'
  $$,
  '42501',
  null,
  'coach A cannot hide a default for coach B'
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

select is(
  (select count(*)::integer from public.default_movements),
  171,
  'coach B can read the shared default library'
);

select is_empty(
  $$ select default_movement_id from public.hidden_default_movements $$,
  'coach B cannot read coach A hide rows'
);

reset role;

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
    delete from public.hidden_default_movements
    where default_movement_id = (
      select id from public.default_movements where name_en = 'Barbell Back Squat'
    )
  $$,
  'coach A can unhide a default movement'
);

insert into public.sessions (
  id, coach_id, performed_on, session_type, status
) values (
  'aaaaaaaa-3333-0000-0000-000000000001',
  'aaaaaaaa-0000-0000-0000-000000000001',
  '2027-01-02',
  'one_to_one',
  'planned'
);

select lives_ok(
  $$
    insert into public.session_slots (
      coach_id, session_id, position, pattern, movement_id, set_count
    )
    select
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-3333-0000-0000-000000000001',
      1,
      'lower_push',
      id,
      3
    from public.default_movements
    where name_en = 'Barbell Back Squat'
  $$,
  'coach A can plan a session with a default movement'
);

select throws_ok(
  $$
    insert into public.session_slots (
      coach_id, session_id, position, pattern, movement_id, set_count
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-3333-0000-0000-000000000001',
      2,
      'lower_push',
      'bbbbbbbb-2222-0000-0000-000000000002',
      3
    )
  $$,
  '23503',
  null,
  'coach A cannot plan a session with coach B custom movement'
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

select is(
  (select count(*)::integer from public.default_movements),
  171,
  'an authenticated user without coach access can read defaults'
);

select throws_ok(
  $$
    insert into public.hidden_default_movements (coach_id, default_movement_id)
    select 'aaaaaaaa-0000-0000-0000-000000000001', id
    from public.default_movements
    where name_en = 'Push-up'
  $$,
  '42501',
  null,
  'a user without coach access cannot hide defaults'
);

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select id from public.default_movements $$,
  '42501',
  null,
  'anonymous users cannot read default movements'
);

select throws_ok(
  $$ select default_movement_id from public.hidden_default_movements $$,
  '42501',
  null,
  'anonymous users cannot read hide rows'
);

reset role;

select * from finish();
rollback;
