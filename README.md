# TrustMeBro

TrustMeBro is a coach–client strength training PWA for independent coaches working with about 5–10 clients, in one-to-one and small-group sessions.

A coach builds sessions from a bilingual (English / Traditional Chinese) movement library, logs sets on a phone in the gym, and tracks attendance, prepaid session packages, and bookings. Phase 1 is coach-only. In Phase 2, clients sign in to see their plan, log their own training, follow their progress, check remaining sessions, and request bookings.

## Why

Clients often need to trust their coach more than they need a detailed explanation. TrustMeBro earns that trust with evidence: every logged set and every progress chart shows the client that following the plan works. The first version replaces Kai-Wei Liao's Google Sheets and Apps Script coaching workflow with one reliable system.

## Status

**Planning.** No application code has been written yet.

## Docs

- [Product specification](docs/PRODUCT.md)
- [Technical proposal (draft, awaiting Product Owner review)](docs/TECH.md)

The frontend is SvelteKit with Svelte 5.

## Workflow

Every piece of work starts as a GitHub issue. One issue maps to one pull request where possible, and the pull request references the issue. Do not commit real client data, exported spreadsheets, or secrets.

## Future monetization

v1 is free for the initial coach and clients. The later direction is a monthly subscription paid by coaches; clients remain free.
