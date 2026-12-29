# TrustMeBro — Product Specification

Status: planning (2026-12-29). Source: the Product Owner's Notion product brief.

Behavior decided by the Product Owner is stated directly. Items marked **Proposed** are working defaults that the Product Owner has not explicitly confirmed.

## 1. Problem and goal

Kai-Wei currently coaches using a master movement-library Google Sheet, one Google Sheet per client or group, and a shared Apps Script. The setup is fragile on a phone: attendance has drifted away from the training log, finishing a session twice can duplicate log rows, per-athlete substitutions break the group layout, and new movements must be added to dropdown lists by hand. Clients cannot see their own progress.

TrustMeBro replaces this workflow. It should let a coach plan, run, and record a session from a phone. In Phase 2, clients also get visibility into their training and remaining sessions.

## 2. Users

- **Coach (primary user and future payer):** an independent, often part-time coach with about 5–10 clients. The first coach is Kai-Wei.
- **Client (athlete):** in Phase 1, a client is a record managed by the coach and has no account. In Phase 2, a client becomes a registered user who can view their plan and progress, log training, and request bookings.
- Studios and gyms with multiple coaches sharing clients are out of scope for both phases.

The product targets the global market from day one: English first, Traditional Chinese second.

## Release phases (decided 2026-12-29)

**Phase 1 — coach only.** Mirror the coach's current Google Sheets and Apps Script workflow. Only the coach signs in with Google. The coach plans sessions, logs training, finishes sessions, manages packages and payments, imports history, and views progress charts. For the calendar, the coach enters working hours and creates bookings, including weekly recurring bookings, and sees open slots and today's bookings. Issues: #1–#8, #10, #11, and #13.

**Phase 2 — client-facing.** Add client invitations and Google sign-in; the client page (plan, history, progress charts, remaining sessions, and payment due); client self-logging; clients viewing open slots; and client booking requests with coach notifications and confirmation. Issues: #9, #12, and #14 (client invitations and Google sign-in, split from #1). Nothing in Phase 2 blocks Phase 1 go-live.

## 3. Success and timeline

- **Time-box:** 6–8 weeks, originally estimated before the split into phases. Re-estimate Phase 1 after the first implementation issues.
- **Phase 1 success:** all current clients migrated and Kai-Wei runs his coaching from TrustMeBro instead of Sheets.
- **Phase 2 success:** every current client of Kai-Wei has successfully registered an account.
- **Phase 2 suggested stretch signal:** each client opens their page or logs at least one set on their own.
- **Development:** Shipyard acts as PM; a dedicated builder agent writes the code. The project is handed to Dot once complexity is high enough. The PM asks Kai-Wei for focused reviews, stating what to test, on which device, and what to look for.

## 4. Requirements

Requirements below belong to Phase 1 unless marked Phase 2.

### 1. Movement library

- Import the existing master library (about 128 movements): `movement_id`, `name_en`, `name_zh`, `pattern`, `equipment`, `laterality`, `load_type` (kg, BW, band, time), aliases, active, and notes.
- Patterns include lower push (下肢推), upper push (上肢推, horizontal or vertical), lower pull (下肢拉), upper pull (上肢拉, horizontal or vertical), Power, carry (走), Core, Core (McGill), and Olympic weightlifting (WL).
- The coach can create, edit, search, and deactivate movements. A new movement is immediately selectable when building a session. Deactivating a movement keeps its history readable.

### 2. Slot-based session builder

- Default slots: lower push → upper push → lower pull → upper pull or Power (alternating between sessions) → Core.
- Typically 3 sets per movement; deadlifts usually have 1 working set.
- Planned load and reps default to that client's last logged result for the movement. If there is no previous result, the value is clearly empty rather than a fake or broken value.
- The coach can change any slot, add or remove sets, and substitute a movement for an individual client.
- The coach can record per-client contraindications (for example, no loaded hip hinges) with a default substitute. The builder warns when a prescribed movement conflicts with a recorded contraindication.

### 3. Group sessions

- Group athletes train the same movements in turns, each with their own loads.
- The coach sees athletes side by side and can quickly switch between them on a phone.
- Substituting a movement for one athlete keeps that athlete's substitute in the same slot; the layout does not break.
- Only athletes who attended consume a session.

### 4. Fast mobile logging for the coach

- Large tap targets and one-tap completion of a set using prefilled values.
- Supports kilograms, bodyweight (existing Sheets record this as 0 kg), bands (existing notation such as Y/O), time, reps, optional RPE, and notes.
- Works when the gym connection is poor or absent, and syncs later. The user can always see whether data is saved locally, syncing, synced, or in conflict.
- In Phase 1, only the coach logs sets. From Phase 2, clients reuse the same logging interface.
- Progress charts per client and movement are available to the coach in Phase 1.

### 5. One-tap Finish

- One action saves the completed sets, attendance, and session consumption in a single transaction.
- Repeated taps, retries, and simultaneous requests never duplicate logs or consume a session twice.
- Applies to both one-to-one and group sessions.

### 6. Packages and payments

- Group clients use 4-session blocks; one-to-one clients use 8-session blocks. **Proposed:** allow the coach to configure block size and price per client or group.
- Each coach sets their own currency. Kai-Wei's default is TWD.
- Homework (self-trained) sessions do not consume package sessions.
- Cancellations and no-shows do not consume package sessions (current rule).
- The coach records payments made outside the app.
- After each session, the coach sees who owes payment: unpaid blocks and clients whose block is used up.
- The coach sees each client's remaining sessions and payment status. Clients see their own in Phase 2.

### 7. Import existing Sheets history

- Import from the existing Google Sheets whose names end in `_Training_Log` (case-insensitive). Both one-to-one and group workbooks have a `Payments` tab, but the columns differ.
- **One-to-one:** import `Log` and `Payments`. There is no Attendance tab; completed sessions are distinct dates with `Log` rows whose status is `done`.
- **Group:** import `Log`, `Attendance`, and `Payments`. The existing balance counts attendance marked TRUE for each athlete, which is not always identical to the dates in `Log`.
- Preserve complimentary sessions and calculate amounts for payments where the amount was left blank, following the Sheet's rules. See [TECH.md](TECH.md#6-import-from-google-sheets) for the mapping.
- **Proposed:** let the coach optionally import `Archive_pre_2026` as training history that never consumes sessions or creates charges. Exclude legacy duplicate workbooks unless the coach explicitly selects them.
- Show a preview and validation errors before committing. Re-importing the same data must not duplicate records.
- Before go-live, show each client's imported balance beside the Sheet summary. Kai-Wei must confirm every client matches.

### 8. Client page — Phase 2

- Clients view their current plan, their own workout history, a progress chart per movement, and remaining sessions and payment status.
- Clients can log their own sets, reps, and loads, including homework training done without the coach.
- Clients see only their own data, never another client's loads, notes, payments, or contraindications.
- Homework sessions do not consume a package session. Only the coach can finish a billable coached session.
- Contraindications are visible only to the coach.

### 9. Google sign-in

- In Phase 1, Google sign-in is for the coach only. The coach manages client records without client accounts.
- **Phase 2:** clients also sign in with Google. The coach creates a client record before the client has an account, then sends an invitation. The client signs in with Google and accepts it, which links the account to the existing client history.

### 10. Calendar

- The coach enters working hours and availability.
- The coach sees which slots are still open and which clients are booked today, including the times.
- The coach can create recurring weekly bookings (for example, every Tuesday at 7 pm).
- The coach creates, reschedules, and cancels bookings. Coach-created bookings are confirmed directly.
- The default session length is 60 minutes.
- **Phase 2:** clients can see the coach's open slots and their own bookings.
- **Phase 2:** a client can request a booking. The coach receives a notification and confirms or declines. **A booking requested by a client is not final until the coach confirms it.**
- Google Calendar sync is later and low priority.

## 5. Payment integrity (hard requirement)

Incorrect payment and package records are the Product Owner's top risk.

- Payments and session consumption are an append-only ledger. Existing entries are never overwritten or deleted.
- A correction is a new reversing or adjusting entry with a required reason.
- Sessions used, sessions remaining, and paid or unpaid status are always derived from the ledger, never stored as editable numbers.
- Finish is idempotent and atomic.
- Only completed, attended coached sessions consume package sessions. Homework, cancellations, and no-shows do not.
- Every payment and attendance change records who made it and when.
- Migration requires a per-client balance comparison and explicit confirmation before go-live.

## 6. Concurrent editing

- Different sets can be edited independently.
- If the coach and a client change the same set (Phase 2), the coach's version wins and both versions are kept in the history.
- **Proposed:** if the coach edits the same set on two devices, keep both values and show the conflict.
- Neither user can change a finished coached session's attendance or ledger except through an audited correction by the coach.

## 7. Out of scope for Phase 1

- All Phase 2 client-facing features, including client invitations, client sign-in, client pages, client self-logging, and client booking requests.

- Google Calendar sync.
- Automatic movement rotation. The session builder still suggests the default slot order, and the coach chooses the movements.
- Automatic payment reminders, online payment processing, and coach subscription billing.
- AI planning integrations and export to Google Sheets.
- Multi-coach studio or gym management, social feeds, and chat.

## 8. Monetization

v1 is free. Later, coaches pay a monthly subscription and clients are always free. Price and tiers are undecided.

## 9. Risks

- Incorrect payment records (top risk; see section 5).
- Phase 2: clients may not want to register with Google.
- Phase 2: sync conflicts when a coach and a client edit the same session.
- Parallel work on SnatchFlow during the 6–8 weeks, plus the calendar added after that estimate.

## 10. Open questions

These are listed as product decisions in [TECH.md](TECH.md#open-questions-for-the-product-owner).
