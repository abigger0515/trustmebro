-- Local-only synthetic users for development. Never use these accounts in production.
-- Password for both accounts: local-dev-password

create extension if not exists pgcrypto;

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
) values
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-1111-1111-111111111111',
    'authenticated',
    'authenticated',
    'coach@localhost.test',
    crypt('local-dev-password', gen_salt('bf')),
    timezone('utc', now()),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Local Coach"}',
    timezone('utc', now()),
    timezone('utc', now()),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-2222-2222-222222222222',
    'authenticated',
    'authenticated',
    'visitor@localhost.test',
    crypt('local-dev-password', gen_salt('bf')),
    timezone('utc', now()),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Local Visitor"}',
    timezone('utc', now()),
    timezone('utc', now()),
    '',
    '',
    '',
    ''
  )
on conflict (id) do nothing;

insert into auth.identities (
  id,
  user_id,
  identity_data,
  provider,
  provider_id,
  last_sign_in_at,
  created_at,
  updated_at
) values
  (
    gen_random_uuid(),
    '11111111-1111-1111-1111-111111111111',
    '{"sub":"11111111-1111-1111-1111-111111111111","email":"coach@localhost.test"}',
    'email',
    '11111111-1111-1111-1111-111111111111',
    timezone('utc', now()),
    timezone('utc', now()),
    timezone('utc', now())
  ),
  (
    gen_random_uuid(),
    '22222222-2222-2222-2222-222222222222',
    '{"sub":"22222222-2222-2222-2222-222222222222","email":"visitor@localhost.test"}',
    'email',
    '22222222-2222-2222-2222-222222222222',
    timezone('utc', now()),
    timezone('utc', now()),
    timezone('utc', now())
  )
on conflict do nothing;

insert into public.profiles (id, display_name)
values
  ('11111111-1111-1111-1111-111111111111', 'Local Coach'),
  ('22222222-2222-2222-2222-222222222222', 'Local Visitor')
on conflict (id) do nothing;

-- The local coach gets a workspace. The visitor stays authenticated without coach access.
insert into public.coaches (profile_id, display_name, default_currency)
values ('11111111-1111-1111-1111-111111111111', 'Local Coach', 'TWD')
on conflict (profile_id) do nothing;

-- Synthetic Phase 1 planning data for local development. Never use real client data.
do $$
declare
  coach uuid;
begin
  select id into coach from public.coaches where profile_id = '11111111-1111-1111-1111-111111111111';
  if coach is null then
    return;
  end if;

  insert into public.clients (id, coach_id, display_name, status, billing) values
    ('11111111-aaaa-0000-0000-000000000001', coach, 'Athlete #1', 'active', 'billed'),
    ('11111111-aaaa-0000-0000-000000000002', coach, 'Athlete #2', 'active', 'billed'),
    ('11111111-aaaa-0000-0000-000000000003', coach, 'Athlete #3', 'active', 'billed'),
    ('11111111-aaaa-0000-0000-000000000004', coach, 'Coach friend', 'active', 'non_billed')
  on conflict (id) do nothing;

  insert into public.movements (
    id, coach_id, movement_id, name_en, name_zh, pattern, equipment, laterality, load_type, aliases, tags, active, notes
  ) values
    ('11111111-bbbb-0000-0000-000000000001', coach, 'SYN-SQ', 'Back squat', '背蹲', 'lower_push', 'barbell', 'bilateral', 'kg', array['squat'], array['loaded hip hinge'], true, ''),
    ('11111111-bbbb-0000-0000-000000000002', coach, 'SYN-BP', 'Bench press', '臥推', 'upper_push', 'barbell', 'bilateral', 'kg', array['bench'], '{}', true, ''),
    ('11111111-bbbb-0000-0000-000000000003', coach, 'SYN-DL', 'Conventional deadlift', '硬舉', 'lower_pull', 'barbell', 'bilateral', 'kg', array['deadlift'], '{}', true, ''),
    ('11111111-bbbb-0000-0000-000000000004', coach, 'SYN-RW', 'Barbell row', '槓鈴划船', 'upper_pull', 'barbell', 'bilateral', 'kg', array['row'], '{}', true, ''),
    ('11111111-bbbb-0000-0000-000000000005', coach, 'SYN-PL', 'Plank', '棒式', 'core', '', 'bilateral', 'time', array['plank'], '{}', true, ''),
    ('11111111-bbbb-0000-0000-000000000006', coach, 'SYN-GB', 'Goblet squat', '高腳杯蹲', 'lower_push', 'kettlebell', 'bilateral', 'kg', array['goblet'], '{}', true, ''),
    ('11111111-bbbb-0000-0000-000000000007', coach, 'SYN-PU', 'Push press', '借力推', 'power', 'barbell', 'bilateral', 'kg', array['push press'], '{}', true, '')
  on conflict (id) do nothing;

  insert into public.set_logs (
    coach_id, client_id, movement_id, performed_on, set_number, load_type, load_kg, reps, notes
  ) values
    (coach, '11111111-aaaa-0000-0000-000000000001', '11111111-bbbb-0000-0000-000000000002', '2026-12-20', 3, 'kg', 40, 8, ''),
    (coach, '11111111-aaaa-0000-0000-000000000002', '11111111-bbbb-0000-0000-000000000002', '2026-12-21', 3, 'kg', 70, 5, ''),
    (coach, '11111111-aaaa-0000-0000-000000000001', '11111111-bbbb-0000-0000-000000000006', '2026-12-18', 3, 'kg', 24, 8, '');

  insert into public.client_contraindications (
    coach_id, client_id, movement_id, tag, description, substitute_movement_id
  ) values
    (coach, '11111111-aaaa-0000-0000-000000000001', null, 'loaded hip hinge', 'No loaded hip hinges', '11111111-bbbb-0000-0000-000000000006'),
    (coach, '11111111-aaaa-0000-0000-000000000001', '11111111-bbbb-0000-0000-000000000003', null, 'No deadlifts', null);

  insert into public.sessions (
    id, coach_id, performed_on, session_type, status, plan_state, created_by_kind, duration_minutes, notes
  ) values
    (
      '11111111-cccc-0000-0000-000000000001',
      coach,
      current_date,
      'group',
      'planned',
      'confirmed',
      'coach',
      60,
      ''
    ),
    (
      '11111111-cccc-0000-0000-000000000002',
      coach,
      current_date,
      'one_to_one',
      'planned',
      'draft',
      'coach',
      60,
      ''
    )
  on conflict (id) do nothing;

  insert into public.session_participants (id, coach_id, session_id, client_id) values
    ('11111111-dddd-0000-0000-000000000001', coach, '11111111-cccc-0000-0000-000000000001', '11111111-aaaa-0000-0000-000000000001'),
    ('11111111-dddd-0000-0000-000000000002', coach, '11111111-cccc-0000-0000-000000000001', '11111111-aaaa-0000-0000-000000000002'),
    ('11111111-dddd-0000-0000-000000000003', coach, '11111111-cccc-0000-0000-000000000002', '11111111-aaaa-0000-0000-000000000001')
  on conflict (id) do nothing;

  insert into public.session_slots (id, coach_id, session_id, position, pattern, movement_id, set_count) values
    ('11111111-eeee-0000-0000-000000000001', coach, '11111111-cccc-0000-0000-000000000001', 1, 'lower_push', '11111111-bbbb-0000-0000-000000000001', 3),
    ('11111111-eeee-0000-0000-000000000002', coach, '11111111-cccc-0000-0000-000000000001', 2, 'upper_push', '11111111-bbbb-0000-0000-000000000002', 3),
    ('11111111-eeee-0000-0000-000000000003', coach, '11111111-cccc-0000-0000-000000000002', 1, 'upper_push', '11111111-bbbb-0000-0000-000000000002', 3)
  on conflict (id) do nothing;

  insert into public.participant_slots (
    coach_id, session_id, participant_id, slot_id, movement_id, contraindication_decision
  ) values
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000001', '11111111-bbbb-0000-0000-000000000006', 'substituted'),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000002', null, 'none'),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000001', null, 'none'),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000002', null, 'none'),
    (coach, '11111111-cccc-0000-0000-000000000002', '11111111-dddd-0000-0000-000000000003', '11111111-eeee-0000-0000-000000000003', null, 'none');

  insert into public.planned_sets (
    coach_id, session_id, participant_id, slot_id, set_number, load_kg, reps
  ) values
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000001', 1, 24, 8),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000001', 2, 24, 8),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000001', 3, 24, 8),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000002', 1, 40, 8),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000002', 2, 40, 8),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000001', '11111111-eeee-0000-0000-000000000002', 3, 40, 8),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000001', 1, 80, 5),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000001', 2, 80, 5),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000001', 3, 80, 5),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000002', 1, 70, 5),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000002', 2, 70, 5),
    (coach, '11111111-cccc-0000-0000-000000000001', '11111111-dddd-0000-0000-000000000002', '11111111-eeee-0000-0000-000000000002', 3, 70, 5),
    (coach, '11111111-cccc-0000-0000-000000000002', '11111111-dddd-0000-0000-000000000003', '11111111-eeee-0000-0000-000000000003', 1, 40, 8);

  -- Synthetic package ledger for local UI. Never use real payment data.
  insert into public.packages (
    id, coach_id, client_id, block_number, capacity, agreed_price_minor,
    per_session_rate_minor, currency, payment_timing
  ) values
    ('11111111-ffff-0000-0000-000000000001', coach, '11111111-aaaa-0000-0000-000000000001', 3, 8, 8000, 1000, 'TWD', 'prepaid'),
    ('11111111-ffff-0000-0000-000000000002', coach, '11111111-aaaa-0000-0000-000000000002', 2, 4, 4000, 1000, 'TWD', 'postpaid'),
    ('11111111-ffff-0000-0000-000000000003', coach, '11111111-aaaa-0000-0000-000000000003', 1, 8, 8000, 1000, 'TWD', 'prepaid')
  on conflict (id) do nothing;

  insert into public.ledger_entries (
    id, coach_id, client_id, package_id, kind, session_delta, amount_minor, currency,
    paid_on, method, note, actor_profile_id, idempotency_key
  ) values
    ('11111111-9999-0000-0000-000000000001', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'session_credit', 8, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000001'),
    ('11111111-9999-0000-0000-000000000002', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'payment', 0, 8000, 'TWD', '2026-12-01', 'transfer', '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000002'),
    ('11111111-9999-0000-0000-000000000011', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000011'),
    ('11111111-9999-0000-0000-000000000012', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000012'),
    ('11111111-9999-0000-0000-000000000013', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000013'),
    ('11111111-9999-0000-0000-000000000014', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000014'),
    ('11111111-9999-0000-0000-000000000015', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000015'),
    ('11111111-9999-0000-0000-000000000016', coach, '11111111-aaaa-0000-0000-000000000001', '11111111-ffff-0000-0000-000000000001', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000016'),
    ('11111111-9999-0000-0000-000000000021', coach, '11111111-aaaa-0000-0000-000000000002', '11111111-ffff-0000-0000-000000000002', 'session_credit', 4, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000021'),
    ('11111111-9999-0000-0000-000000000022', coach, '11111111-aaaa-0000-0000-000000000002', '11111111-ffff-0000-0000-000000000002', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000022'),
    ('11111111-9999-0000-0000-000000000023', coach, '11111111-aaaa-0000-0000-000000000002', '11111111-ffff-0000-0000-000000000002', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000023'),
    ('11111111-9999-0000-0000-000000000024', coach, '11111111-aaaa-0000-0000-000000000002', '11111111-ffff-0000-0000-000000000002', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000024'),
    ('11111111-9999-0000-0000-000000000025', coach, '11111111-aaaa-0000-0000-000000000002', '11111111-ffff-0000-0000-000000000002', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000025'),
    ('11111111-9999-0000-0000-000000000031', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_credit', 8, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000031'),
    ('11111111-9999-0000-0000-000000000032', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'payment', 0, 8000, 'TWD', '2026-12-15', 'cash', '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000032'),
    ('11111111-9999-0000-0000-000000000033', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000033'),
    ('11111111-9999-0000-0000-000000000034', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000034'),
    ('11111111-9999-0000-0000-000000000035', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000035'),
    ('11111111-9999-0000-0000-000000000036', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000036'),
    ('11111111-9999-0000-0000-000000000037', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000037'),
    ('11111111-9999-0000-0000-000000000038', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000038'),
    ('11111111-9999-0000-0000-000000000039', coach, '11111111-aaaa-0000-0000-000000000003', '11111111-ffff-0000-0000-000000000003', 'session_consumed', -1, 0, 'TWD', null, null, '', '11111111-1111-1111-1111-111111111111', '11111111-8888-0000-0000-000000000039')
  on conflict (id) do nothing;
end $$;
