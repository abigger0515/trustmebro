begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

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
  id, coach_id, movement_id, name_en, name_zh, pattern, equipment, laterality, load_type, aliases, tags, active, notes
) values
  (
    'aaaaaaaa-2222-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'SYN-A1', 'Coach A squat', '教練A蹲', 'lower_push', 'barbell', 'bilateral', 'kg',
    array['squat'], array['loaded hip hinge'], true, ''
  ),
  (
    'bbbbbbbb-2222-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'SYN-B1', 'Coach B squat', '教練B蹲', 'lower_push', 'barbell', 'bilateral', 'kg',
    array['squat'], '{}', true, ''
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
  $$ select movement_id from public.movements order by movement_id $$,
  $$ values ('SYN-A1') $$,
  'coach A sees only their own movements'
);

select is_empty(
  $$ select id from public.movements where movement_id = 'SYN-B1' $$,
  'coach A cannot read coach B movements'
);

select throws_ok(
  $$
    insert into public.movements (
      coach_id, movement_id, name_en, pattern, load_type
    ) values (
      'bbbbbbbb-0000-0000-0000-000000000002', 'SYN-STOLEN', 'Stolen', 'core', 'time'
    )
  $$,
  '42501',
  null,
  'coach A cannot insert a movement into coach B library'
);

select lives_ok(
  $$
    insert into public.movements (
      coach_id, movement_id, name_en, name_zh, pattern, load_type, tags
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'SYN-A2',
      'Coach A carry',
      '教練A農夫走',
      'carry',
      'kg',
      array['carry']
    )
  $$,
  'coach A can create a movement in their own library'
);

select results_eq(
  $$
    update public.movements
    set name_en = 'Coach A squat edited'
    where movement_id = 'SYN-A1'
    returning name_en
  $$,
  $$ values ('Coach A squat edited') $$,
  'coach A can edit their own movement'
);

select is_empty(
  $$
    update public.movements
    set name_en = 'Hacked'
    where movement_id = 'SYN-B1'
    returning id
  $$,
  'coach A cannot edit coach B movements'
);

select results_eq(
  $$
    update public.movements
    set active = false
    where movement_id = 'SYN-A1'
    returning active
  $$,
  $$ values (false) $$,
  'coach A can deactivate their own movement'
);

select results_eq(
  $$ select name_en from public.movements where movement_id = 'SYN-A1' $$,
  $$ values ('Coach A squat edited') $$,
  'a deactivated movement remains readable to the owning coach'
);

select throws_ok(
  $$
    insert into public.movements (
      coach_id, movement_id, name_en, pattern, load_type
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001', 'SYN-A2', 'Duplicate', 'core', 'time'
    )
  $$,
  '23505',
  null,
  'the same movement_id cannot be inserted twice for one coach'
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
  $$ select movement_id from public.movements order by movement_id $$,
  $$ values ('SYN-B1') $$,
  'coach B sees only their own movements'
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
  $$ select id from public.movements $$,
  'a user without coach access cannot read movements'
);

select throws_ok(
  $$
    insert into public.movements (
      coach_id, movement_id, name_en, pattern, load_type
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001', 'SYN-VIS', 'Visitor', 'core', 'time'
    )
  $$,
  '42501',
  null,
  'a user without coach access cannot create movements'
);

reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select id from public.movements $$,
  '42501',
  null,
  'anonymous users cannot read movements'
);

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);
set local role authenticated;

select throws_ok(
  $$ delete from public.movements where movement_id = 'SYN-A2' $$,
  '42501',
  null,
  'authenticated coaches cannot delete movements'
);

reset role;

select * from finish();
rollback;
