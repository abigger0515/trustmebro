begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is_empty(
  $$
    select c.relname::text
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
      and not exists (
        select 1
        from pg_catalog.pg_depend d
        where d.classid = 'pg_catalog.pg_class'::regclass
          and d.objid = c.oid
          and d.deptype = 'e'
      )
  $$,
  'every table in public has row level security enabled'
);

select is_empty(
  $$
    select p.oid::regprocedure::text
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and pg_catalog.has_function_privilege('anon', p.oid, 'execute')
  $$,
  'no security definer function in public is executable by anon'
);

select ok(
  (
    select prosecdef and proconfig @> array['search_path=public']
    from pg_proc
    where oid = 'public.ensure_coach_workspace(text)'::regprocedure
  ),
  'ensure_coach_workspace is security definer with a fixed search_path'
);

select is_empty(
  $$
    select table_name::text
    from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee = 'anon'
      and table_name in (
        'profiles',
        'coaches',
        'clients',
        'movements',
        'client_contraindications',
        'sessions',
        'session_participants',
        'session_slots',
        'participant_slots',
        'planned_sets',
        'set_logs',
        'logging_slots',
        'set_drafts',
        'set_draft_revisions',
        'set_draft_conflicts',
        'sync_operations',
        'mcp_access_tokens',
        'session_agent_events',
        'packages',
        'ledger_entries',
        'audit_events',
        'default_movements',
        'hidden_default_movements'
      )
  $$,
  'anon has no grants on coaching tables'
);

select * from finish();
rollback;
