# TrustMeBro — Technical Proposal

> **DRAFT — awaiting Product Owner review.** The Product Owner chose SvelteKit (Svelte 5) for the frontend on 2026-12-29. Other technical choices in this document remain proposals. Review and approve them, or record changes, before starting implementation.

Phase 1 is coach-only and replaces the current Sheets workflow. Phase 2 adds all client-facing features. Build the Phase 2 components only when Phase 2 starts; Phase 1 data should remain compatible with linking client accounts later.

## 1. Recommended stack

| Area | Proposal | Reason |
| --- | --- | --- |
| App | TypeScript, SvelteKit with Svelte 5, Vite; `@sveltejs/adapter-static` (or `@sveltejs/adapter-cloudflare`); PWA using vite-plugin-pwa or a SvelteKit service worker | Frontend chosen by the Product Owner. Deploy to Cloudflare Pages. **Proposed:** adapter-static in SPA mode with an index fallback, and one service worker (SvelteKit's `src/service-worker.ts`) for offline caching. Use only one of the two PWA approaches. |
| UI and language | Mobile-first responsive UI, a SvelteKit-compatible i18n library (for example, Paraglide JS or svelte-i18n) | English by default, Traditional Chinese second. Keep all UI strings in translation files. See Responsive layout below. |
| Backend | Supabase: Postgres, Auth (Google OAuth), Row Level Security, Edge Functions | One provider covers relational transactions, authentication, and access control at low cost. |
| Local storage | IndexedDB (for example, Dexie) | Persistent drafts and an offline sync queue. |
| Notifications (Phase 2) | Web Push through the service worker, sent by an Edge Function | No native app required. |
| Hosting | Cloudflare Pages (free tier) | Static hosting with preview deployments. Cloudflare Pages supports commercial use on its free plan; Vercel's Hobby plan is limited to non-commercial personal use, which matters if the product later charges subscriptions. |
| CI | GitHub Actions | Lint, type checks, unit tests, database and RLS tests, and build on every pull request. |

### Responsive layout

Every screen must work on a phone and on a desktop. Phone layouts keep large tap targets (at least 48px) and a single-column flow. Desktop layouts use the extra width: wider tables or lists with more columns, and list-plus-detail side by side where a record is selected. Do not stretch a phone layout across a wide window.

Show one movement name for the current UI language. Traditional Chinese uses `name_zh` and falls back to `name_en` when the Chinese name is empty. English uses `name_en`. Do not show both names side by side. Search still matches English names, Chinese names, and aliases in either language.

The initial scale is one coach and about 5–10 clients. Check current free-tier quotas before creating accounts. Supabase free projects can pause after inactivity and have limited backup options, so keep regular manual exports and re-evaluate the plan before charging coaches. Use separate development and production environments; keep real client data only in production.

## 2. Authentication and access control

- Supabase Auth with Google as the only provider. In Phase 1, Google sign-in is for coaches only; clients do not sign in.
- Phase 1: the coach creates and manages client records independently of accounts. Deny access to coaching data for any authenticated user who is not the owning coach.
- Phase 2: the coach issues a single-use, expiring invitation that links a client's Google account to an existing client record. Store only a hash of the invitation token.
- Enable RLS on every exposed table and deny access by default.
- A coach can access only their own workspace. In Phase 2, a client can read only rows belonging to their linked client record.
- Phase 2: do not expose shared group-session rows directly if those rows contain other athletes' data. Use narrowly scoped views or functions for any shared information.
- Phase 2: clients see open calendar slots through a function that returns only available time ranges. They never read other clients' bookings.
- Writes to the ledger, attendance, Finish, and booking decisions go through Postgres functions that check the caller. Restrict direct INSERT/UPDATE/DELETE rights on protected tables.
- Security-definer functions must fix search_path, validate auth.uid(), and be tested. The service-role key stays in Edge Functions and is never shipped to the browser.
- Contraindications are health-related and visible only to the coach. Store only what the coach needs, and keep coach-private notes separate so clients cannot read them in Phase 2.
- Composite foreign keys (including coach_id) prevent linking a record to another coach's client.

## 3. Data model sketch

All primary keys are UUIDs unless noted. Coach-owned tables include coach_id. Store instants as timestamptz and training dates as local dates.

| Table | Purpose and main fields |
| --- | --- |
| profiles | One row per auth.users user: display name, locale, time zone. |
| coaches | profile_id, display name, time zone, default currency (chosen per coach; TWD for Kai-Wei). |
| clients | coach_id, nullable profile_id, display name, status, per-session rate and currency. Phase 1 clients have no accounts; profile_id is linked in Phase 2. |
| client_invitations (Phase 2) | client_id, token hash, expiry, accepted time. |
| client_contraindications | client_id, movement or movement tag, description, default substitute movement. Movement tags such as "loaded hip hinge" let one rule cover a category. |
| groups, group_members | Named small groups and their clients. |
| movements | coach_id, original movement_id as an external key, names, pattern, equipment, laterality, load type, aliases, tags, active flag, notes. |
| sessions | coach_id, date, type (one-to-one, group, homework), status (planned, in progress, finished), plan_state (draft, confirmed), created_by_kind (coach, agent), optional booking. Only confirmed sessions appear on that day's list for running and logging. Agent-created sessions start as drafts. |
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
| recurring_booking_rules | Weekday, local start time, duration (default 60 minutes), time zone, client or group, start and end dates. |
| bookings | Coach, client or group, start and end (default 60 minutes), status confirmed / cancelled / no-show; Phase 2 adds requested / declined. Optional recurring rule, who decided and when. |
| notifications, push_subscriptions (Phase 2) | In-app notifications and each device's Web Push subscription, with delivery status. |
| import_batches | Source label, file hash, row counts, actor, and status. |
| import_mappings | Source spreadsheet identifier + tab + stable source row key to imported entity, unique per source. |
| migration_reconciliations | Per-client comparison against the Sheet, confirming user, and time. |

### Ledger

ledger_entries fields: coach_id, client_id, package_id, kind (session_credit, session_consumed, payment, reversal), signed session delta, signed money amount in minor currency units, currency, related attendance event, reversed entry, reason, actor, creation time, and a unique idempotency key.

- **Proposed:** when the coach creates a package, a session_credit entry records the agreed number of sessions. A payment entry records money actually received. This keeps an unpaid package visible.
- Each attended coached session creates one session_consumed entry for that client, allocated to the oldest package with remaining sessions (**proposed** first-in, first-out allocation).
- Remaining sessions = sum of session deltas. Paid status is derived by comparing recorded payments with the package's agreed price.
- Each coach sets their own currency; Kai-Wei uses TWD.
- Support complimentary session credits as distinct ledger entries with zero payment amount and a note explaining the credit.
- Homework sessions, cancellations, and no-shows never create a session_consumed entry.
- If a client trains with no remaining sessions, the **proposed** behavior is to record the consumed session without a package and show that the client needs a new package, so attendance is not lost.
- Database triggers reject UPDATE and DELETE on ledger entries, attendance events, and audit events.
- A correction appends a reversal or adjustment with a required reason. Allow at most one full reversal per original entry.
- Finish creates all logs, attendance events, ledger entries, and audit events in one Postgres transaction.

## 4. Offline logging and sync

1. Cache the assigned session and the needed movements on the device while online.
2. Save every change to IndexedDB first. Each queued operation has a client-generated UUID idempotency key, the author, and the base version of the record.
3. Send queued operations in order when the app goes online, reopens, or returns to the foreground. Do not rely solely on Background Sync, which is not available in every mobile browser.
4. The server stores processed operation keys and returns the original result for a repeat.
5. Use optimistic versions per set. If the coach and a client edit the same set (Phase 2), the coach's version wins and both versions are retained. **Proposed:** if the coach edits the same set on two devices, keep both values and show the conflict.
6. Finish is queued after all of that session's pending set operations. The UI shows "pending sync" until the server confirms it. The server remains the authority for attendance and balance.
7. Separate local data by signed-in user. Clear cached data on sign-out, warning first if unsynced changes exist.

## 5. Calendar and notifications

- Store recurring availability and bookings as local weekday and time plus an IANA time zone, so daylight-saving changes preserve local time.
- Materialize recurring bookings for a bounded future window and extend it as needed.
- Default session length is 60 minutes.
- Phase 1: the coach enters working hours and creates one-off and weekly recurring bookings. Coach-created bookings are confirmed directly.
- Use a Postgres exclusion constraint to prevent overlapping confirmed bookings for the same coach. In Phase 2, confirming a request checks the current state inside a transaction.
- **Phase 2, proposed:** a pending request does not reserve the slot exclusively; the coach can confirm at most one of several overlapping requests.
- **Phase 2 notifications:** Create an in-app notification in the same transaction as the booking request. An Edge Function then sends Web Push and records delivery. If push fails, the in-app notification remains available.
- Phase 2: a push message contains minimal information and opens the pending request.
- Phase 2: remove subscriptions when the push service reports them expired (HTTP 404 or 410). Keep VAPID private keys on the server.
- **iOS (Phase 2):** Web Push works only on iOS/iPadOS 16.4 and later, and only after the user adds the PWA to the Home Screen and opens it from there. Ask for notification permission after a user action.
- Booking, requesting, declining, or cancelling a booking does not consume a session. No-shows do not consume a session either (current rule).

## 6. Import from Google Sheets

Source workbooks have names ending in `_Training_Log`. Match this suffix case-insensitively. The current workbooks are one group workbook and one workbook per one-to-one client, plus one legacy duplicate workbook. The structure below was checked on 2026-12-29.

1. The coach downloads each tab as CSV (File → Download → Comma-separated values): the master Movements tab, and from each workbook `Log` and `Payments`, plus `Attendance` for the group. Optional: `Profile` or `Roster`, `Blocks`, and `Archive_pre_2026`. Export calculated values for computed columns, not formulas.
2. Support both existing `Log` layouts:
   - One-to-one `Log`: `block · session`, `date`, `movement`, `set`, `planned_kg`, `planned_reps`, `kg`, `reps`, `RPE`, `notes`, then automatic columns `movement_id`, `pattern`, `status`, `session_no`, `block`, `session_in_block`, `volume`, `e1RM`.
   - Group `Log`: the same fields plus `athlete` after `date`.
   - Detect the header row and map by header name. Ignore separator columns. Status values include `done`, `no data`, and `PLANNED`. Only `done` rows count as completed training; show other rows in the preview and do not import them as completed sets.
3. Parse CSV in the browser and let the coach map spreadsheets and athlete names to clients. Identify the one-to-one client from `Profile` (`field`, `value`, `notes`; fields include `student_name`, `start_date`, and injuries / limitations) or ask the coach to select one. A group `Roster` has `name`, `start_date`, and `notes`, plus group settings in a separate area. Import injuries and limitations as coach-private notes only.
4. Match movements by `movement_id`, then by the bracketed legacy ID (for example, the ID at the end of the existing display label), then by exact English name, Chinese name, or alias. Unmatched movements require manual mapping.
5. Preserve legacy values: Y/O and other band labels, 0 kg as bodyweight, optional RPE, and missing reps. Keep the original value for rows that cannot be parsed cleanly.
6. Import payments using the appropriate layout. Both layouts have a summary area to the right of the payment records. Use that area only for the rate and for reconciliation.

   | Source | Input columns (header row 1) | Computed amount and summary |
   | --- | --- | --- |
   | One-to-one `Payments` | `date_paid`, `amount_TWD`, `sessions_purchased (blank = 8)`, `block_no`, `method`, `note` | Effective amount in column G. Summary in H:I, including the per-session rate. |
   | Group `Payments` | `date_paid`, `athlete`, `block`, `sessions (blank = 4)`, `amount_TWD (blank = auto)`, `method`, `note` | Effective amount in column H. Per-session rate and summary in J:P. |

   - Apply the same defaults as the Sheets: a blank session count means 8 for one-to-one and 4 for the group; a blank amount means sessions multiplied by that workbook's per-session rate. An explicit zero remains zero.
   - Resolve each effective amount during import and store that fixed amount in the ledger with its source, so a later change to the rate does not rewrite history. Retain the current per-session rate for future packages.
   - Support complimentary sessions: method `complimentary`, amount 0, with the number of free sessions in the session-count column. Record them as complimentary credits, not as money received.
   - Preserve notes. Some notes say the original payment date was not recorded and was set to the block end date, or that the amount was assumed. Flag these notes in the preview.
   - Each source payment row creates its session credit and its corresponding payment or complimentary credit exactly once. Link these entries and do not double-count sessions.
7. Derive consumed sessions using the same source as the existing balance:
   - One-to-one: one consumed session per distinct `Log` date with at least one `done` row.
   - Group: one consumed session per athlete per date marked TRUE in `Attendance`. The Attendance layout is `date`, one TRUE/FALSE column per athlete, `note`, and a separate summary area.
   - Never consume a session twice when both a log and an attendance record exist. Preserve Attendance notes. Show any difference between group Attendance and group Log dates as a warning, and keep Attendance as the basis of the group balance.
   - Existing remaining balance = sessions granted by Payments (including complimentary sessions) minus completed or attended sessions. Preserve negative balances, which represent sessions taken but not yet paid for, and show them as payment due.
8. **Proposed:** `Archive_pre_2026` is an optional training-history import. The existing group workbook states that archived sessions are not counted toward sessions or blocks and are not charged. Imported archived rows must not create ledger entries.
9. **Proposed:** exclude legacy duplicate workbooks (for example, a workbook whose tabs are prefixed `old_`) by default, and warn if two selected workbooks map to the same client. Never merge workbooks automatically because their names match case-insensitively.
10. `Blocks` is mostly computed from completed sessions, with a manually entered phase and goal or notes per block. **Proposed:** importing the manual phase notes is optional; do not import the computed block tables as ledger entries.
11. Show a dry-run preview with counts, warnings, and errors. Commit each valid batch atomically.
12. Use stable source identifiers so repeating an import does not create duplicates. The source Sheets have no payment IDs; use the workbook identifier, tab, and source row, and detect changed source files so a re-import cannot silently duplicate or alter payments. Identical-looking legitimate sets must not be merged solely because their values are equal.
13. Produce the reconciliation screen: for each client, compare sessions granted, attended or completed sessions, remaining sessions, and effective payment amounts with the Sheet summary. If the summary cannot be read, ask the coach to enter the source summary for comparison.
14. Do not commit exported CSVs or real client data to the repository. Tests use synthetic fixtures.

## 7. Testing

- Unit tests for load defaults, ledger calculations, both payment CSV layouts, blank-value defaults, complimentary credits, CSV parsing, and calendar time zones.
- Database tests for transactional Finish, concurrent Finish calls, ledger immutability, and overlapping booking confirmations.
- Phase 1 RLS tests with two coaches and an authenticated non-coach user. Phase 2 adds tests with two clients in the same group.
- Mobile browser tests for offline logging and reconnection, plus manual checks on real iPhone and Android phones.

## 8. MCP server for agent session planning

Issue #19 exposes TrustMeBro to the coach's own agents through a remote MCP server.

### Hosting

The server is a Supabase Edge Function at `/functions/v1/mcp`. That keeps hosting on the existing Supabase stack, next to Auth and Postgres, and avoids a second runtime on Cloudflare Pages. The function uses the official MCP TypeScript SDK (`@modelcontextprotocol/server`) and Streamable HTTP. The gateway JWT check is off because MCP clients send a TrustMeBro access token, not a Supabase user JWT. The function authenticates every request itself.

### Authentication choice

**Chosen approach: revocable per-coach personal access tokens, created and revoked in Settings.**

OAuth via Supabase Auth is now documented for Claude, ChatGPT, Cursor, and VS Code. It was not chosen for this first MCP release:

- Common clients named in the issue, including the coach's own assistant bot, Cursor, and Claude Desktop, can send `Authorization: Bearer <token>`. That is enough to connect without a public consent flow.
- ChatGPT connectors prefer OAuth and a public HTTPS URL. This app is not deployed yet, and a consent screen plus dynamic client registration would add a second auth surface before the coach workflow is live.
- The acceptance rule is that Settings revocation stops access immediately. A personal access token is looked up on every MCP request, so a revoked token fails on the next call. An OAuth access token is a JWT that stays valid until it expires unless the server adds a separate grant-status check.
- An OAuth access token is a normal coach JWT. Without extra claim checks, that JWT could call PostgREST directly and confirm, finish, or delete. A personal access token is useless outside the MCP function.

The function hashes the bearer token, looks up an unrevoked row, then mints a 60-second coach JWT with `trustmebro_mcp=true`. All reads and writes use that JWT, so the same Row Level Security as the app applies. Database triggers then refuse confirm, Finish, deletes, ledger-related writes, and any change to a session that is not a draft.

OAuth can be added later if ChatGPT or another client cannot send a bearer token. Until then, Settings tokens are the supported path.

### Tools

Read: `list_clients`, `get_client`, `get_client_history`, `search_movements`, `get_session`.

Write: `create_draft_session`, `update_draft_session`. Drafts apply the same contraindication substitute and warning rules as the app. Agent-created sessions stay Draft until the coach confirms them in the app. Each create or update writes a `session_agent_events` row.

Out of scope for MCP: ledger, payments, bookings, Finish, and deletes.

## 9. Open questions for the Product Owner

### Decisions already made (2026-12-29)

- Frontend: SvelteKit with Svelte 5.
- Phase 1 is coach-only; client-facing features move to Phase 2.
- One-to-one payment records are in the Sheets whose names end in `_Training_Log`.
- Homework sessions do not consume package sessions.
- Cancellations and no-shows do not consume sessions, for now.
- Default session length: 60 minutes.

### Defaults already communicated to the Product Owner

- If the coach and a client edit the same set, the coach wins and both versions are kept.
- Each coach sets their own currency; Kai-Wei uses TWD.
- Contraindications are visible only to the coach.
- Phase 2: confirming or declining a booking request notifies the client.
- Phase 2: clients join only through the Google account invited by the coach.

### Remaining questions

1. Do you approve the remaining stack: Supabase and Cloudflare Pages?
2. **Separate balances:** if the same client does both group and one-to-one sessions, are those separate balances?
3. **Calendar:** how far ahead should recurring bookings appear?
4. **Backups:** is manual export enough during the initial free period, or should production data use a paid backup plan?
5. **Phase 2 booking requests:** may several clients request the same slot, and who can cancel or reschedule a booking?
