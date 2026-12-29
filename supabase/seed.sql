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
