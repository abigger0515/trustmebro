# Package and payment ledger

Issue #6. Payment records are append-only. Balances and paid status are derived from `ledger_entries`. They are never stored as editable numbers.

## Rules

- Create a per-client block with size 4, 8, or a custom count, prepaid or postpaid, and an agreed price. Terms can change on the next block. A new block prefills size, timing, and price from the previous block.
- Creating a block writes a `session_credit` for the block size. Recording a payment writes a `payment`. Complimentary sessions write a `complimentary` credit with amount 0.
- A blank payment amount defaults to sessions × the block rate when a rate is stored; otherwise it defaults to the unpaid remainder of that block.
- Corrections append a `reversal` with a required reason, actor, and time. Existing ledger rows, packages, and audit events cannot be updated or deleted.
- Remaining sessions = sum of `session_delta`. Paid status compares recorded payments with the block price.
- Non-billed clients have no blocks, payments, who-owes entry, or renew/collect reminders.
- Homework, cancellations, no-shows, and absences do not consume sessions.

Reminders: prepaid at 1 session remaining → renew. Postpaid when the block is used up and unpaid → collect.

## Finish API (issue #7)

Issue #7 must call this Postgres function once per client inside the Finish transaction. Do not insert ledger rows from the client.

```sql
select public.consume_package_session(
  p_client_id uuid,
  p_session_id uuid,
  p_idempotency_key uuid,
  p_attendance text default 'attended', -- attended | absent | cancelled | no_show
  p_attendance_event_id uuid default null
);
```

The TypeScript wrapper is `consumePackageSession` in `src/lib/api.ts`.

Return value (`jsonb`):

| `status` | Meaning |
| --- | --- |
| `consumed` | One session was consumed. `remaining` is the derived balance after the write. |
| `skipped` | No ledger write. `reason` is `homework`, `cancelled`, `no_show`, `absent`, or `non_billed`. |
| `duplicate` | The same idempotency key, or the same session and client, already consumed a session. |

Allocation is first-in, first-out: the oldest block with remaining sessions. If the client has no remaining sessions, consumption is still recorded with `package_id` null so attendance is not lost and the client shows as needing a new block.

Retries with the same `p_idempotency_key` return the original result. A second consume for the same `session_id` and `client_id` returns `duplicate` and does not consume again.

The function is `security definer`, checks `auth.uid()`, and requires the owning coach. Direct `INSERT`/`UPDATE`/`DELETE` on `packages`, `ledger_entries`, and `audit_events` is revoked from `authenticated`.

## Apply on hosted projects

After this migration is merged, development and production need:

```sh
npx supabase db push
```
