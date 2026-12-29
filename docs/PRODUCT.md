# TrustMeBro — Product Specification

Status: planning (2026-12-29). Source: the Product Owner's Notion product brief.

Behavior decided by the Product Owner is stated directly. Items marked **Proposed** are working defaults that the Product Owner has not explicitly confirmed.

## 1. Problem and goal

Kai-Wei currently coaches using a master movement-library Google Sheet, one Google Sheet per client or group, and a shared Apps Script. The setup is fragile on a phone: attendance has drifted away from the training log, finishing a session twice can duplicate log rows, per-athlete substitutions break the group layout, and new movements must be added to dropdown lists by hand. Clients cannot see their own progress.

TrustMeBro replaces this workflow. It should let a coach plan, run, and record a session from a phone, and give clients visibility into their training and remaining sessions.

## 2. Users

- **Coach (primary user and future payer):** an independent, often part-time coach with about 5–10 clients. The first coach is Kai-Wei.
- **Client (athlete):** a registered user who can view their plan and progress, log training, and request bookings.
- Studios and gyms with multiple coaches sharing clients are out of scope for v1.

The product targets the global market from day one: English first, Traditional Chinese second.

## 3. Success and timeline

- **Time-box:** 6–8 weeks. The Product Owner kept all original MVP items and later added the calendar (item 10). The additional calendar scope is a schedule risk.
- **Success:** every current client of Kai-Wei has been migrated and has successfully registered an account.
- **Suggested stretch signal:** each client opens their page or logs at least one set on their own.
- **Development:** Shipyard acts as PM; a dedicated builder agent writes the code. The project is handed to Dot once complexity is high enough. The PM asks Kai-Wei for focused reviews, stating what to test, on which device, and what to look for.

## 4. MVP requirements

All ten items are in v1.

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
- Coach and client use the same logging interface.

### 5. One-tap Finish

- One action saves the completed sets, attendance, and session consumption in a single transaction.
- Repeated taps, retries, and simultaneous requests never duplicate logs or consume a session twice.
- Applies to both one-to-one and group sessions.

### 6. Packages and payments

- Group clients use 4-session blocks; one-to-one clients use 8-session blocks. **Proposed:** allow the coach to configure block size and price per client or group.
- The coach records payments made outside the app.
- After each session, the coach sees who owes payment: unpaid blocks and clients whose block is used up.
- Both coach and client see the client's remaining sessions and payment status.

### 7. Import existing Sheets history

- Import Log, Attendance, and Payments from existing client and group Sheets.
- One-to-one Sheets currently have no Attendance or Payments tabs. The importer and cutover must support a coach-confirmed way to establish those clients' history and balances.
- Show a preview and validation errors before committing. Re-importing the same data must not duplicate records.
- Before go-live, show each client's imported balance beside the Sheet summary. Kai-Wei must confirm every client matches.

### 8. Client page

- Clients view their current plan, their own workout history, a progress chart per movement, and remaining sessions and payment status.
- Clients can log their own sets, reps, and loads, including homework training done without the coach.
- Clients see only their own data, never another client's loads, notes, payments, or contraindications.
- **Proposed:** homework sessions do not consume a coached session. Only the coach can finish a billable coached session.

### 9. Google sign-in

- Both coaches and clients sign in with Google.
- **Proposed:** the coach creates a client record before the client has an account, then sends an invitation. The client signs in with Google and accepts it, which links the account to the existing client history.

### 10. Calendar

- The coach enters working hours and availability.
- The coach sees which slots are still open and which clients are booked today, including the times.
- The coach can create recurring weekly bookings (for example, every Tuesday at 7 pm).
- Clients can see the coach's open slots and their own bookings.
- A client can request a booking. The coach receives a notification and confirms or declines. **A booking requested by a client is not final until the coach confirms it.**
- Google Calendar sync is later and low priority.

## 5. Payment integrity (hard requirement)

Incorrect payment and package records are the Product Owner's top risk.

- Payments and session consumption are an append-only ledger. Existing entries are never overwritten or deleted.
- A correction is a new reversing or adjusting entry with a required reason.
- Sessions used, sessions remaining, and paid or unpaid status are always derived from the ledger, never stored as editable numbers.
- Finish is idempotent and atomic.
- Every payment and attendance change records who made it and when.
- Migration requires a per-client balance comparison and explicit confirmation before go-live.

## 6. Concurrent editing (proposed)

- Different sets can be edited independently.
- If the coach and a client change the same set, the app shows both values instead of silently discarding one.
- Neither user can change a finished coached session's attendance or ledger except through an audited correction by the coach.

## 7. Out of scope for v1

- Google Calendar sync.
- Automatic movement rotation. The session builder still suggests the default slot order, and the coach chooses the movements.
- Automatic payment reminders, online payment processing, and coach subscription billing.
- AI planning integrations and export to Google Sheets.
- Multi-coach studio or gym management, social feeds, and chat.

## 8. Monetization

v1 is free. Later, coaches pay a monthly subscription and clients are always free. Price and tiers are undecided.

## 9. Risks

- Incorrect payment records (top risk; see section 5).
- Clients may not want to register with Google.
- Sync conflicts when a coach and a client edit the same session.
- Parallel work on SnatchFlow during the 6–8 weeks, plus the calendar added after that estimate.

## 10. Open questions

These are listed as product decisions in [TECH.md](TECH.md#open-questions-for-the-product-owner).
