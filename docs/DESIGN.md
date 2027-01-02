# TrustMeBro visual design

Phase 1 coach PWA. This document records the direction for issue #27, including the structural pass after the first reskin. Flows stay as decided in #16.

## Direction

TrustMeBro is a gym-floor coaching tool: scan today’s sessions, plan on a wide screen, and log sets with one thumb. The visual world is **Minimalism & Swiss Style** with a **healthcare teal** palette and Traditional Chinese typography.

That combination comes from ui-ux-pro-max searches for a professional coaching / healthcare app. Consumer fitness “vibrant orange + OLED black” was rejected. The warm beige canvas was dropped after Impeccable flagged it as a cream-palette default.

The first pass changed tokens only. The second pass changes structure: lists are flat rows, Today is a dated agenda, the builder leads with a one-line summary, and logging makes the current load × reps the focus.

## Typography

- One family: **Noto Sans TC** (400/500/700), self-hosted
- Fallbacks: PingFang TC, Noto Sans CJK TC, Microsoft JhengHei
- Noto Serif TC was tried for headings and then removed. At 16–22px, CJK serif strokes look heavy and slightly muddy on a phone in the gym; sans with a clear size/weight scale scans faster and matches Operate-mode UI.
- Scale: page title 28px/700, section 22px/700, body 16px/400, meta 13px/500 muted
- Loads, reps, dates, and tables use `tabular-nums`
- Active logging values use a 44px display size so the current set is readable at arm’s length

## Color tokens

Light theme uses cool clinical paper, never beige. Dark theme uses near-black `#12191c`, never `#000`.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--bg` | `#f3fafb` | `#12191c` | Page |
| `--surface` | `#ffffff` | `#1b2428` | Nav, dialogs, grouped forms |
| `--surface-2` | `#e7f3f5` | `#243036` | Segmented tracks |
| `--ink` | `#134e4a` | `#e7f3f5` | Body text |
| `--muted` | `#3d5c66` | `#b7c9ce` | Secondary text |
| `--line` | `#c5dde3` | `#334248` | Hairlines |
| `--accent` | `#0e6678` | `#5ec4d4` | Primary actions, current nav |
| `--accent-ink` | `#f4fcfd` | `#102026` | Text on accent |
| `--ok` | `#047857` | `#7dcaa0` | Saved / success |
| `--danger` | `#b42318` | `#f0a8a0` | Destructive |
| `--warn` | `#9a3412` | `#f0c48a` | Contraindications, conflicts |

## Space, radius, motion

- Spacing rhythm: 4 / 8 / 12 / 16 / 24 / 32 / 48
- Radius: 12px only on grouped surfaces, dialogs, and inputs; list rows are square with hairlines
- Elevation: no card shadows; dialogs keep a soft offset shadow
- Motion: 180ms ease-out on color/opacity only; `prefers-reduced-motion` disables it
- Touch: `--tap` is 48px

## Structure by screen

- **Today:** date as the strong header (`Sat, Jan 2` / `1月 2 日 週六`). Sessions have no clock time in the data model, so each row shows order, names, type + duration, and a compact Start (play + text). Empty state explains the next step and links to New session.
- **Sessions / Clients / Movements:** phone lists are hairline rows, not bordered cards. Desktop keeps tables.
- **Builder:** one-line summary (`1/2 · Group · 60 min · 2 clients`) with an edit icon that expands date/type/minutes. Athlete switcher is compact chips. Start / Confirm is the primary action in a sticky bottom bar on phone. Slot rows stay collapsed until tapped. Add slot shows a fixed search icon and one horizontally scrollable row of the 10 leaf pattern chips; a new slot stays pending until ✓. Swap still opens the slide-over.
- **Logging:** pattern label is gone. Current load × reps is the large readout; steppers sit under it; Done is the one filled button. Completed sets are dense one-line rows.
- **Client detail:** name, block/payment placeholder, and next session first; history follows as hairline sections.
- Cards remain only where a surface groups a form (Settings, sign-in, new client/movement).

## Layout rules kept from #16

- Bottom nav: Today / Sessions / Clients / Movements; Settings and Sign out stay in the header
- Icons for secondary actions; Start session, Done, Save, Confirm, and confirm dialogs keep text
- Logging Focus / All sets, builder collapse, long-press reorder, and the swap slide-over are unchanged
- Light and dark follow the system with a Settings override
- Phone and desktop stay first-class; zh-TW strings stay in sync with English

## Detector notes

Source scan `npx impeccable detect src/` is regex-only and reports 0 findings. Rendered URL scans: current `main` `/` has 1 warning (`cream-palette`) on desktop and phone, plus 1 advisory straggler on phone. After this pass, `/`, `/zh-tw`, and `/auth/callback` report 0 findings.
