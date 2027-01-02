# TrustMeBro visual design

Phase 1 coach PWA. This document records the direction chosen for issue #27. Flows stay as decided in #16.

## Direction

TrustMeBro is a gym-floor coaching tool: scan today’s sessions, plan on a wide screen, and log sets with one thumb. The visual world is **Minimalism & Swiss Style** with a **healthcare teal** palette, cool paper surfaces, and Traditional Chinese typography.

That combination comes from ui-ux-pro-max searches for a professional coaching / healthcare app (`--design-system`, `--domain style|color|typography|ux|product`). Consumer fitness “vibrant orange + OLED black” was rejected: this product is a coach’s record, not a workout social app. The previous warm beige canvas was also dropped; Impeccable flagged it as a cream-palette default.

Operate-mode craft stays restrained: one accent, 1px borders instead of stacked shadows, 12px radii, and a single primary action per screen.

## Typography

- Headings: **Noto Serif TC** (600/700)
- Body and UI: **Noto Sans TC** (400/500/700)
- Fallbacks: PingFang TC, Noto Sans/Serif CJK TC, Microsoft JhengHei
- Both faces cover Traditional Chinese and Latin
- Loads, reps, dates, and tables use `tabular-nums`
- Scale: 12 / 14 / 16 / 18 / 24 / 32

Fonts are self-hosted through `@fontsource/noto-sans-tc` and `@fontsource/noto-serif-tc`.

## Color tokens

Light theme uses cool clinical paper, never beige. Dark theme uses near-black `#12191c`, never `#000`.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--bg` | `#f3fafb` | `#12191c` | Page |
| `--surface` | `#ffffff` | `#1b2428` | Cards, nav, dialogs |
| `--surface-2` | `#e7f3f5` | `#243036` | Inset panels, segmented tracks |
| `--ink` | `#134e4a` | `#e7f3f5` | Body text |
| `--muted` | `#3d5c66` | `#b7c9ce` | Secondary text |
| `--line` | `#c5dde3` | `#334248` | Borders |
| `--accent` | `#0e6678` | `#5ec4d4` | Primary actions, current nav |
| `--accent-ink` | `#f4fcfd` | `#102026` | Text on accent |
| `--ok` | `#047857` | `#7dcaa0` | Saved / success |
| `--danger` | `#b42318` | `#f0a8a0` | Destructive |
| `--warn` | `#9a3412` | `#f0c48a` | Contraindications, conflicts |

Primary teal is darkened from the Healthcare App swatch `#0891b2` so white-adjacent text on filled buttons meets contrast. Success green is reserved for completed state, not a second CTA.

## Space, radius, motion

- Spacing rhythm: 4 / 8 / 12 / 16 / 24 / 32 / 48
- Radius: 12px surfaces, 10px controls, pills for chips and icon nav
- Elevation: border first; dialogs and the drag lift keep a soft offset shadow
- Motion: 180ms ease-out on color/opacity only; `prefers-reduced-motion` disables it
- Touch: `--tap` is 48px; icon buttons keep a 48×48 hit area

## Layout rules kept from #16

- Bottom nav: Today / Sessions / Clients / Movements; Settings and Sign out stay in the header
- Icons for secondary actions; Start session, Done, Save, Confirm, and confirm dialogs keep text
- Logging Focus / All sets, builder collapse, and the slide-over picker are unchanged
- Light and dark follow the system with a Settings override
- Phone and desktop stay first-class; zh-TW strings stay in sync with English

## Hierarchy and nesting

Each screen has one filled primary action. Session blocks on Today keep a card because they are the work objects. Logging no longer wraps athlete rows in a second card: the logger is one surface, athletes are divided by rules, and the active set sits on `--surface-2`. Builder slots stay compact rows. Empty states use the same card language with more padding.

## Detector notes

Source scan `npx impeccable detect src/` reports 0 findings before and after; that scan is regex-only. URL scans of the running app are the rendered check: before, `/` had 1 warning (`cream-palette`) on desktop and phone, plus 1 advisory straggler on phone. After, `/`, `/zh-tw`, and `/auth/callback` report 0 findings.
