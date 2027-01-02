begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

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
  );

insert into public.profiles (id, display_name) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Coach A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Coach B');

insert into public.coaches (id, profile_id, display_name, default_currency) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Coach A', 'TWD'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Coach B', 'USD');

insert into public.clients (id, coach_id, display_name, status) values
  ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Athlete #1', 'active'),
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'Athlete #2', 'active');

insert into public.mcp_access_tokens (id, coach_id, name, token_prefix, token_hash) values
  (
    'aaaaaaaa-8888-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    'Coach A token',
    'tmb_aaaaaaaa',
    repeat('a', 64)
  ),
  (
    'bbbbbbbb-8888-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    'Coach B token',
    'tmb_bbbbbbbb',
    repeat('b', 64)
  );

insert into public.sessions (
  id, coach_id, performed_on, session_type, status, plan_state, created_by_kind
) values
  (
    'aaaaaaaa-4444-0000-0000-000000000001',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2026-12-30',
    'one_to_one',
    'planned',
    'draft',
    'coach'
  ),
  (
    'aaaaaaaa-4444-0000-0000-000000000003',
    'aaaaaaaa-0000-0000-0000-000000000001',
    '2026-12-29',
    'one_to_one',
    'planned',
    'confirmed',
    'coach'
  ),
  (
    'bbbbbbbb-4444-0000-0000-000000000002',
    'bbbbbbbb-0000-0000-0000-000000000002',
    '2026-12-30',
    'one_to_one',
    'planned',
    'draft',
    'coach'
  );

-- Coach A sees only their own tokens and never the hash column through a normal select of granted columns.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}',
  true
);
set local role authenticated;

select results_eq(
  $$ select name from public.mcp_access_tokens order by name $$,
  $$ values ('Coach A token') $$,
  'coach A sees only their own MCP tokens'
);

select is_empty(
  $$ select id from public.mcp_access_tokens where name = 'Coach B token' $$,
  'coach A cannot read coach B MCP tokens'
);

select throws_ok(
  $$ select token_hash from public.mcp_access_tokens $$,
  '42501',
  null,
  'authenticated cannot read token hashes'
);

select lives_ok(
  $$ select public.create_mcp_access_token('Cursor') $$,
  'coach A can create an MCP token'
);

select results_eq(
  $$ select count(*)::integer from public.mcp_access_tokens $$,
  $$ values (2) $$,
  'creating a token adds one row for coach A'
);

-- MCP request as coach A.
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated","trustmebro_mcp":"true","mcp_token_id":"aaaaaaaa-8888-0000-0000-000000000001"}',
  true
);

select results_eq(
  $$ select display_name from public.clients order by display_name $$,
  $$ values ('Athlete #1') $$,
  'an MCP request as coach A reads only coach A clients'
);

select is_empty(
  $$ select id from public.clients where display_name = 'Athlete #2' $$,
  'an MCP request as coach A cannot read coach B clients'
);

select is_empty(
  $$ select id from public.sessions where id = 'bbbbbbbb-4444-0000-0000-000000000002' $$,
  'an MCP request as coach A cannot read coach B sessions'
);

select throws_ok(
  $$ update public.sessions set plan_state = 'confirmed' where id = 'aaaaaaaa-4444-0000-0000-000000000001' $$,
  'P0001',
  'mcp requests cannot confirm sessions',
  'an MCP request cannot confirm a draft'
);

select throws_ok(
  $$ update public.sessions set notes = 'nope' where id = 'aaaaaaaa-4444-0000-0000-000000000003' $$,
  'P0001',
  'mcp requests can only update draft sessions',
  'an MCP request cannot update a confirmed session'
);

select throws_ok(
  $$ delete from public.sessions where id = 'aaaaaaaa-4444-0000-0000-000000000001' $$,
  'P0001',
  'mcp requests cannot delete sessions',
  'an MCP request cannot delete a session'
);

select throws_ok(
  $$ insert into public.set_logs (
    coach_id, client_id, movement_id, performed_on, set_number, load_type, load_kg, reps
  ) values (
    'aaaaaaaa-0000-0000-0000-000000000001',
    'aaaaaaaa-1111-0000-0000-000000000001',
    'aaaaaaaa-2222-0000-0000-000000000001',
    '2026-12-30',
    1,
    'kg',
    40,
    5
  ) $$,
  'P0001',
  'mcp requests cannot change this table',
  'an MCP request cannot write set logs'
);

select lives_ok(
  $$
    insert into public.sessions (
      id, coach_id, performed_on, session_type, status, plan_state, created_by_kind
    ) values (
      'aaaaaaaa-4444-0000-0000-000000000009',
      'aaaaaaaa-0000-0000-0000-000000000001',
      '2026-12-31',
      'one_to_one',
      'planned',
      'confirmed',
      'coach'
    )
  $$,
  'an MCP request can insert a session row that the trigger rewrites to an agent draft'
);

select results_eq(
  $$
    select plan_state || ':' || created_by_kind
    from public.sessions
    where id = 'aaaaaaaa-4444-0000-0000-000000000009'
  $$,
  $$ values ('draft:agent') $$,
  'MCP-created sessions are stored as agent drafts'
);

select throws_ok(
  $$
    insert into public.sessions (
      coach_id, performed_on, session_type
    ) values (
      'bbbbbbbb-0000-0000-0000-000000000002',
      '2026-12-31',
      'one_to_one'
    )
  $$,
  '42501',
  null,
  'an MCP request as coach A cannot insert a session for coach B'
);

select lives_ok(
  $$
    insert into public.session_agent_events (coach_id, session_id, action)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'aaaaaaaa-4444-0000-0000-000000000009',
      'created'
    )
  $$,
  'an MCP request can record an agent audit event'
);

-- Revocation is immediate for consume_mcp_access_token.
reset role;
update public.mcp_access_tokens
set revoked_at = timezone('utc', now())
where id = 'aaaaaaaa-8888-0000-0000-000000000001';

select is_empty(
  $$ select token_id from public.consume_mcp_access_token(repeat('a', 64)) $$,
  'a revoked token cannot be consumed'
);

select isnt_empty(
  $$ select token_id from public.consume_mcp_access_token(repeat('b', 64)) $$,
  'coach B token still works after coach A revokes theirs'
);

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', true);
select set_config(
  'request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated","trustmebro_mcp":"true"}',
  true
);
set local role authenticated;

select throws_ok(
  $$ select public.create_mcp_access_token('Agent minted') $$,
  'P0001',
  'mcp requests cannot manage access tokens',
  'an MCP request cannot create another access token'
);

select * from finish();
rollback;
