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
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'Athlete #2', 'active');

-- Coach A can read only their own workspace and clients.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);
set local role authenticated;

select results_eq(
  $$ select display_name from public.coaches order by display_name $$,
  $$ values ('Coach A') $$,
  'coach A sees only their own coach row'
);

select results_eq(
  $$ select display_name from public.clients order by display_name $$,
  $$ values ('Athlete #1') $$,
  'coach A sees only their own clients'
);

select is_empty(
  $$ select id from public.clients where display_name = 'Athlete #2' $$,
  'coach A cannot read coach B clients'
);

select is_empty(
  $$ select id from public.coaches where display_name = 'Coach B' $$,
  'coach A cannot read coach B workspace'
);

select throws_ok(
  $$
    insert into public.clients (coach_id, display_name)
    values ('bbbbbbbb-0000-0000-0000-000000000002', 'Stolen athlete')
  $$,
  '42501',
  null,
  'coach A cannot insert a client into coach B workspace'
);

select lives_ok(
  $$
    insert into public.clients (coach_id, display_name)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'New athlete')
  $$,
  'coach A can create a client in their own workspace'
);

select results_eq(
  $$
    update public.clients
    set display_name = 'Athlete #1 edited'
    where display_name = 'Athlete #1'
    returning display_name
  $$,
  $$ values ('Athlete #1 edited') $$,
  'coach A can edit their own client'
);

select is_empty(
  $$
    update public.clients
    set display_name = 'Hacked'
    where display_name = 'Athlete #2'
    returning id
  $$,
  'coach A cannot edit coach B clients'
);

select results_eq(
  $$
    update public.clients
    set status = 'archived'
    where display_name = 'Athlete #1 edited'
    returning status
  $$,
  $$ values ('archived') $$,
  'coach A can archive their own client'
);

select results_eq(
  $$
    update public.coaches
    set default_currency = 'JPY'
    where display_name = 'Coach A'
    returning default_currency::text
  $$,
  $$ values ('JPY'::text) $$,
  'coach A can set their own currency'
);

reset role;

-- Coach B cannot see coach A data.
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}',
  true
);
set local role authenticated;

select results_eq(
  $$ select display_name from public.clients order by display_name $$,
  $$ values ('Athlete #2') $$,
  'coach B sees only their own clients'
);

select is_empty(
  $$ select id from public.clients where coach_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'coach B cannot read coach A clients'
);

reset role;

-- Authenticated user without a coach workspace cannot read coaching data.
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}',
  true
);
set local role authenticated;

select is_empty(
  $$ select id from public.coaches $$,
  'a user without coach access cannot read coach workspaces'
);

select is_empty(
  $$ select id from public.clients $$,
  'a user without coach access cannot read clients'
);

select throws_ok(
  $$
    insert into public.clients (coach_id, display_name)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'Visitor athlete')
  $$,
  '42501',
  null,
  'a user without coach access cannot create clients'
);

reset role;

-- Signed-out visitors cannot read coaching tables.
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select throws_ok(
  $$ select id from public.clients $$,
  '42501',
  null,
  'anonymous users cannot read clients'
);

select throws_ok(
  $$ select id from public.coaches $$,
  '42501',
  null,
  'anonymous users cannot read coaches'
);

select * from finish();
rollback;
