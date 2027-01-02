#!/usr/bin/env bash
# Apply the synthetic training-log import twice against local Supabase and
# assert that the second run creates no extra rows.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

OUT="${TMPDIR:-/tmp}/trustmebro-training-log-import.sql"
npm run import:training-log -- generate \
  --log tests/fixtures/training-log/Log.csv \
  --payments tests/fixtures/training-log/Payments.csv \
  --overrides tests/fixtures/training-log/overrides.yaml \
  --client-name "Fixture Athlete" \
  --client-type one-to-one \
  --billing billed \
  --payment-timing prepaid \
  --rate 1000 \
  --from 2026-01-01 \
  --to 2026-12-31 \
  --coach-email coach@localhost.test \
  --out "$OUT"

apply() {
  npx supabase db query --file "$OUT" --agent=no >/dev/null
}

counts() {
  npx supabase db query --agent=no --output csv "
    select
      (select count(*) from public.clients where display_name = 'Fixture Athlete') as clients,
      (select count(*) from public.sessions s
         join public.session_participants p on p.session_id = s.id
         join public.clients c on c.id = p.client_id
         where c.display_name = 'Fixture Athlete') as sessions,
      (select count(*) from public.set_logs l
         join public.clients c on c.id = l.client_id
         where c.display_name = 'Fixture Athlete') as sets,
      (select count(*) from public.packages p
         join public.clients c on c.id = p.client_id
         where c.display_name = 'Fixture Athlete') as packages,
      (select count(*) from public.ledger_entries e
         join public.clients c on c.id = e.client_id
         where c.display_name = 'Fixture Athlete') as ledger,
      (select coalesce(sum(e.session_delta), 0) from public.ledger_entries e
         join public.clients c on c.id = e.client_id
         where c.display_name = 'Fixture Athlete') as remaining
  "
}

apply
first="$(counts)"
apply
second="$(counts)"

echo "first run:"
echo "$first"
echo "second run:"
echo "$second"

if [[ "$first" != "$second" ]]; then
  echo "idempotent rerun changed row counts" >&2
  exit 1
fi

# Missing coach must fail loudly and write nothing new.
MISSING="${TMPDIR:-/tmp}/trustmebro-training-log-missing-coach.sql"
npm run import:training-log -- generate \
  --log tests/fixtures/training-log/Log.csv \
  --payments tests/fixtures/training-log/Payments.csv \
  --overrides tests/fixtures/training-log/overrides.yaml \
  --client-name "Fixture Athlete" \
  --coach-email missing-coach@example.test \
  --rate 1000 \
  --from 2026-01-01 \
  --to 2026-12-31 \
  --out "$MISSING"

if npx supabase db query --file "$MISSING" --agent=no >/dev/null 2>&1; then
  echo "missing coach SQL should have failed" >&2
  exit 1
fi

# A session on an imported date that this importer did not create must abort.
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 <<'SQL'
insert into public.sessions (
  id, coach_id, performed_on, session_type, status, plan_state, created_by_kind, duration_minutes, notes
)
select
  '99999999-9999-9999-9999-999999999999',
  c.coach_id,
  '2026-01-06',
  'one_to_one',
  'finished',
  'confirmed',
  'coach',
  60,
  'foreign history'
from public.clients c
where c.display_name = 'Fixture Athlete';

insert into public.session_participants (coach_id, session_id, client_id)
select c.coach_id, '99999999-9999-9999-9999-999999999999', c.id
from public.clients c
where c.display_name = 'Fixture Athlete';
SQL

if npx supabase db query --file "$OUT" --agent=no >/dev/null 2>&1; then
  echo "foreign session on an imported date should have aborted the import" >&2
  exit 1
fi

echo "idempotent rerun ok"
