# TrustMeBro — Technical Proposal

> **DRAFT — awaiting Product Owner review.** Nothing in this document is a final technical decision. Review and approve it, or record changes, before starting implementation.

## 1. Recommended stack

| Area | Proposal | Reason |
| --- | --- | --- |
| App | TypeScript, React, Vite, vite-plugin-pwa | Mainstream ecosystem and libraries, and a static build that is simple to cache for offline use. SvelteKit is a good alternative, but static React + Vite needs no separate app server. |
| UI and language | Mobile-first responsive UI, i18next | English by default, Traditional Chinese second. Keep all UI strings in translation files. |
| Backend | Supabase: Postgres, Auth (Google OAuth), Row Level Security, Edge Functions | One provider covers relational transactions, authentication, and access control at low cost. |
| Local storage | IndexedDB (for example, Dexie) | Persistent drafts and an offline sync queue. |
| Notifications | Web Push through the service worker, sent by an Edge Function | No native app required. |
| Hosting | Cloudflare Pages (free tier) | Static hosting with preview deployments. Cloudflare Pages supports commercial use on its free plan; Vercel's Hobby plan is limited to non-commercial personal use, which matters if the product later charges subscriptions. |
| CI | GitHub Actions | Lint, type checks, unit tests, database and RLS tests, and build on every pull request. |

The initial scale is one coach and about 5–10 clients. Check current free-tier quotas before creating accounts. Supabase free projects can pause after inactivity and have limited backup options, so keep regular manual exports and re-evaluate the plan before charging coaches. Use separate development and production environments; keep real client data only in production.

## 2. Authentication and access control

- Supabase Auth with Google as the only provider in v1.
- The coach creates client records independently of accounts and issues a single-use, expiring invitation. Store only a hash of the invitation token.
- Enable RLS on every exposed table and deny access by default.
- A coach can access only their own workspace. A client can read only rows belonging to their linked client record.
- Do not expose shared group-session rows directly if those rows contain other athletes' data. Use narrowly scoped views or functions for any shared information.
- Clients see open calendar slots through a function that returns only available time ranges. They never read other clients' bookings.
- Writes to the ledger, attendance, Finish, and booking decisions go through Postgres functions that check the caller. Restrict direct INSERT/UPDATE/DELETE rights on protected tables.
- Security-definer functions must fix search_path, validate auth.uid(), and be tested. The service-role key stays in Edge Functions and is never shipped to the browser.
- Contraindications are health-related. Store only what the coach needs, and keep coach-private notes separate so clients cannot read them.
- Composite foreign keys (including coach_id) prevent linking a record to another coach's client.

## 3. Data model sketch

All primary keys are UUIDs unless noted. Coach-owned tables include coach_id. Store instants as timestamptz and training dates as local dates.

| Table | Purpose and main fields |
| --- | --- |
| profiles | One row per auth.users user: display name, locale, time zone. |
| coaches | profile_id, display name, time zone, default currency. |
| clients | coach_id, nullable profile_id, display name, status. Can exist before the client registers. |
| client_invitations | client_id, token hash, expiry, accepted time. |
| client_contraindications | client_id, movement or movement tag, description, default substitute movement. Movement tags such as "loaded hip hinge" let one rule cover a category. |
| groups, group_members | Named small groups and their clients. |
| movements | coach_id, original movement_id as an external key, names, pattern, equipment, laterality, load type, aliases, tags, active flag, notes. |
| sessions | coach_id, date, type (one-to-one, group, homework), status (planned, in progress, finished), optional booking. |
| session_participants | One row per client in a session. |
| session_slots | Ordered pattern slots within a session: base movement and number of sets. |
| participant_slots | Per-client movement override for a slot. |
| planned_sets | Per client, slot, and set number: planned load or band, reps, duration. |
| set_drafts | Editable, versioned actual values entered before Finish. |
| finish_events | One per finished session: session, actor, server time, idempotency key. Unique on session_id. |
| set_logs | Completed sets: client, session, slot, movement, set number, load type, kilograms or band label or duration, reps, RPE, notes, author, import source. Imported history may allow missing reps. |
| attendance_events | Append-only attendance per client and session, linked to the finish event or an import. Corrections reference the earlier event. |
| packages | Per-client packages/blocks: block type (group or one-to-one), block number, capacity, agreed price, currency. Once used, changes require an audited adjustment or a new package. |
| ledger_entries | Append-only payment and session-consumption records (see below). |
| audit_events | Actor, action, entity, time, and reason for payment, attendance, and other sensitive changes. |
| availability_rules | Coach's weekly working hours: weekday, local start and end time, time zone, effective dates. |
| availability_exceptions | One-off unavailable periods or extra availability. |
| recurring_booking_rules | Weekday, local start time, duration, time zone, client or group, start and end dates. |
| bookings | Coach, client or group, start and end, status requested / confirmed / declined / cancelled, optional recurring rule, who decided and when. |
| notifications, push_subscriptions | In-app notifications and each device's Web Push subscription, with delivery status. |
| import_batches | Source label, file hash, row counts, actor, and status. |
| import_mappings | Source spreadsheet identifier + tab + stable source row key to imported entity, unique per source. |
| migration_reconciliations | Per-client comparison against the Sheet, confirming user, and time. |

### Ledger

ledger_entries fields: coach_id, client_id, package_id, kind (session_credit, session_consumed, payment, reversal), signed session delta, signed money amount in minor currency units, currency, related attendance event, reversed entry, reason, actor, creation time, and a unique idempotency key.

- **Proposed:** when the coach creates a package, a session_credit entry records the agreed number of sessions. A payment entry records money actually received. This keeps an unpaid package visible.
- Each attended coached session creates one session_consumed entry for that client, allocated to the oldest package with remaining sessions (**proposed** first-in, first-out allocation).
- Remaining sessions = sum of session deltas. Paid status is derived by comparing recorded payments with the package's agreed price.
- If a client trains with no remaining sessions, the **proposed** behavior is to record the consumed session without a package and show that the client needs a new package, so attendance is not lost.
- Database triggers reject UPDATE and DELETE on ledger entries, attendance events, and audit events.
- A correction appends a reversal or adjustment with a required reason. Allow at most one full reversal per original entry.
- Finish creates all logs, attendance events, ledger entries, and audit events in one Postgres transaction.

## 4. Offline logging and sync

1. Cache the assigned session and the needed movements on the device while online.
2. Save every change to IndexedDB first. Each queued operation has a client-generated UUID idempotency key, the author, and the base version of the record.
3. Send queued operations in order when the app goes online, reopens, or returns to the foreground. Do not rely solely on Background Sync, which is not available in every mobile browser.
4. The server stores processed operation keys and returns the original result for a repeat.
5. Use optimistic versions per set. If the base version differs, keep both values and ask the user to resolve the conflict.
6. Finish is queued after all of that session's pending set operations. The UI shows "pending sync" until the server confirms it. The server remains the authority for attendance and balance.
7. Separate local data by signed-in user. Clear cached data on sign-out, warning first if unsynced changes exist.

## 5. Calendar and notifications

- Store recurring availability and bookings as local weekday and time plus an IANA time zone, so daylight-saving changes preserve local time.
- Materialize recurring bookings for a bounded future window and extend it as needed.
- Use a Postgres exclusion constraint to prevent overlapping confirmed bookings for the same coach. Confirming a request checks the current state inside a transaction.
- **Proposed:** a pending request does not reserve the slot exclusively; the coach can confirm at most one of several overlapping requests. Coach-created bookings are confirmed directly.
- Create an in-app notification in the same transaction as the booking request. An Edge Function then sends Web Push and records delivery. If push fails, the in-app notification remains available.
- A push message contains minimal information and opens the pending request.
- Remove subscriptions when the push service reports them expired (HTTP 404 or 410). Keep VAPID private keys on the server.
- **iOS:** Web Push works only on iOS/iPadOS 16.4 and later, and only after the user adds the PWA to the Home Screen and opens it from there. Ask for notification permission after a user action.
- Under the **proposed** default, booking, requesting, declining, or cancelling a booking does not itself consume a session.

## 6. Import from Google Sheets

1. The coach downloads each tab as CSV (File → Download → Comma-separated values): the master Movements tab, and each client's Log, Attendance, and Payments tabs.
2. Support both existing Log layouts: one-to-one (date, movement, set, planned kg, planned reps, kg, reps, RPE, notes) and group (the same fields with an athlete column). Allow a leading empty column and detect the header row.
3. Parse CSV in the browser and let the coach map spreadsheets and athlete names to clients.
4. Match movements by the bracketed legacy ID (for example, the ID at the end of the existing display label), then by exact English name, Chinese name, or alias. Unmatched movements require manual mapping.
5. Preserve legacy values: Y/O and other band labels, 0 kg as bodyweight, optional RPE, and missing reps. Keep the original value for rows that cannot be parsed cleanly.
6. Show a dry-run preview with counts, warnings, and errors. Commit each valid batch atomically.
7. Use stable source identifiers so repeating an import does not create duplicates. Identical-looking legitimate sets must not be merged solely because their values are equal.
8. Attendance and Payments determine historical package balances. Derive one-to-one attendance from completed logs only after the coach reviews it, and allow the coach to enter existing one-to-one payments or a confirmed opening balance as ledger entries.
9. Produce the reconciliation screen: for each client, compare attended sessions, payments or paid blocks, and remaining sessions with the Sheet summary.
10. Do not commit exported CSVs or real client data to the repository. Tests use synthetic fixtures.

## 7. Testing

- Unit tests for load defaults, ledger calculations, CSV parsing, and calendar time zones.
- Database tests for transactional Finish, concurrent Finish calls, ledger immutability, and overlapping booking confirmations.
- RLS tests with two coaches and two clients in the same group.
- Mobile browser tests for offline logging and reconnection, plus manual checks on real iPhone and Android phones.

## 8. Open questions for the Product Owner

1. Do you approve React + Vite, Supabase, and Cloudflare Pages?
2. **Conflicts:** if the coach and a client edit the same set, should the app show both values and let the user choose, or should the coach always win?
3. **Homework:** should client-logged homework sessions never consume a package session?
4. **One-to-one history:** one-to-one Sheets have no Attendance or Payments tabs. Where are those payment records stored, or should the coach enter a confirmed opening balance for each client?
5. **Billing rules:** can a client train before paying for a new block? If the same client does both group and one-to-one sessions, are those separate balances? Which currency is the default?
6. **Calendar rules:** what is the default session length, and how far ahead should recurring bookings appear?
7. **Pending requests and cancellation:** may several clients request the same slot? Who can cancel or reschedule, and do cancellations or no-shows consume a session?
8. **Notifications:** should clients also receive a notification when the coach confirms or declines? Which phone does the coach use?
9. **Invitations and privacy:** should invitations be restricted to a specific Google email? Can clients see the contraindications recorded about them?
10. **Backups:** is manual export enough during the initial free period, or should production data use a paid backup plan?
