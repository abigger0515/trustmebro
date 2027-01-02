# Training log import script

Reusable CLI that turns one client's `_Training_Log` CSV exports into a dry-run report and one idempotent SQL transaction. This is the tool for issue #38 until the in-app import in issue #8 exists.

Keep real client CSVs and generated SQL out of git. Put them in `import-data/` (gitignored). Tests use only the synthetic files under `tests/fixtures/training-log/`.

## Inputs

Export calculated values, not formulas:

- `Log` tab: `block · session`, `date`, `movement` (`English 中文 [ID]`), `set`, `planned_kg`, `planned_reps`, `kg`, `reps`, `RPE`, `notes`. Derived columns from K onward are ignored.
- `Payments` tab: `date_paid`, `amount_TWD`, `sessions_purchased (blank = 8)`, `block_no`, `method`, `note`. Summary cells to the right are used for the per-session rate and reconciliation.

## Commands

From the repository root, after `npm install`:

```sh
npm run import:training-log -- dry-run \
  --log import-data/Log.csv \
  --payments import-data/Payments.csv \
  --client-name "Fixture Athlete" \
  --client-type one-to-one \
  --billing billed \
  --payment-timing prepaid \
  --rate 1000 \
  --from 2026-01-01 \
  --to 2026-12-31 \
  --coach-email coach@example.com \
  --overrides import-data/overrides.yaml
```

`dry-run` prints row counts, completed sets, skipped rows, sessions, unmatched movements, questionable rows, and the derived balance versus the Payments summary. It writes nothing. Dry-run cannot query the database, so it always warns that the named client may already exist. The generated SQL guard covers that case.

```sh
npm run import:training-log -- generate \
  --log import-data/Log.csv \
  --payments import-data/Payments.csv \
  --client-name "Fixture Athlete" \
  --client-type one-to-one \
  --billing billed \
  --payment-timing prepaid \
  --rate 1000 \
  --from 2026-01-01 \
  --to 2026-12-31 \
  --coach-email coach@example.com \
  --overrides import-data/overrides.yaml \
  --out import-data/out/training-log-import.sql
```

`generate` writes one SQL file whose body is a single `DO` block. That block is one transaction and raises if the coach email is missing or has no coach workspace. Defaults: `--log import-data/Log.csv`, `--payments import-data/Payments.csv`, `--out import-data/out/training-log-import.sql`, `--client-type one-to-one`, `--billing billed`, `--payment-timing prepaid`, `--currency TWD`.

The SQL reuses a client with the same display name. If that client already has packages or ledger entries that this importer did not create, the transaction aborts. Pass `--allow-existing-packages` to `generate` only when appending onto those rows is intended. A rerun of the same import is allowed because those packages and ledger rows carry this importer's idempotency keys.

If a previous run already appended a duplicate credit, reverse that ledger entry with `reverse_ledger_entry` and a reason, then import again without the flag. Do not update or delete ledger rows.

## Overrides file

JSON or YAML. `line` is the CSV line number (header is line 1).

```yaml
log:
  - line: 12
    exclude: true
  - line: 15
    kg: 60
    reps: 5
    notes: coach correction
  - line: 18
    bodyweight: true
  - line: 21
    movement: Barbell Back Squat
payments:
  - line: 3
    exclude: true
  - line: 4
    amount_twd: 0
    sessions_purchased: 8
    method: complimentary
    note: gift sessions
movements:
  High bar squat: Barbell Back Squat
```

The same structure works as JSON.

## Apply the SQL on a linked remote project

Link the project once (`npx supabase login` and `npx supabase link --project-ref <project-ref>`), then run the generated file with the current Supabase CLI. `supabase db query` is the command that executes a SQL file. In CLI 3.8 it sends one statement, which is why `generate` writes a single `DO` block:

```sh
npx supabase db query --remote --yes --file "$(pwd)/import-data/out/training-log-import.sql"
```

`--remote` targets the linked project. `--yes` is required because a hosted write asks for confirmation. `--file` should be an absolute path.

If the Management API rejects a large file, run the same SQL through Postgres:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f import-data/out/training-log-import.sql
```

Use the project's database URI from the Supabase dashboard. Do not commit that URI.

Rerunning the same SQL does not duplicate sessions, sets, packages, payments, or ledger entries. Ledger writes go through `create_package`, `record_payment`, `record_complimentary`, and `consume_package_session`. The script sets `request.jwt` claims to the coach profile so those functions see `auth.uid()`.

## Import rules

- High bar / Low bar squat map to Barbell Back Squat. Front, Zercher, and Box squat stay separate.
- Only rows with actual results become completed sets. `no data` and `PLANNED` rows are reported and skipped.
- Extra sets written in notes stay in notes.
- A set with reps but no load reuses the first loaded set of the same movement that day.
- A set with reps, no load, and no note is bodyweight.
- Bands and `BW` notes map to the matching load type.
- One-to-one consumption is one session per distinct date with at least one completed set.
- Blank `sessions_purchased` becomes 8. A blank amount becomes sessions × rate. An explicit 0 is kept. Inferred values are flagged in ledger notes.
