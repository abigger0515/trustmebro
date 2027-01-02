# TrustMeBro

TrustMeBro is a coach–client strength training PWA for independent coaches working with about 5–10 clients, in one-to-one and small-group sessions.

A coach builds sessions from a bilingual (English / Traditional Chinese) movement library, logs sets on a phone in the gym, and tracks attendance, prepaid session packages, and bookings. Phase 1 is coach-only. In Phase 2, clients sign in to see their plan, log their own training, follow their progress, check remaining sessions, and request bookings.

## Why

Clients often need to trust their coach more than they need a detailed explanation. TrustMeBro earns that trust with evidence: every logged set and every progress chart shows the client that following the plan works. The first version replaces Kai-Wei Liao's Google Sheets and Apps Script coaching workflow with one reliable system.

## Status

**Phase 1 in progress.** Issue #1 added the SvelteKit PWA scaffold, CI, local Supabase, coach Google sign-in, and client records. Issue #2 adds the bilingual movement library, CSV import, and coach-only RLS for movements. Issue #3 adds the slot-based session builder. Issue #5 adds coach set logging with offline sync. Issue #3 adds the slot-based session builder, last-result defaults, and coach-only contraindications.

## Docs

- [Product specification](docs/PRODUCT.md)
- [Technical proposal](docs/TECH.md)
- [Visual design system](docs/DESIGN.md)

The Product Owner chose this stack on 2026-12-29:

- SvelteKit (Svelte 5, TypeScript, Vite), installable PWA
- Supabase (Postgres, Auth, Row Level Security)
- Cloudflare Pages hosting

`docs/TECH.md` still records some later proposals. This foundation follows the chosen stack and uses `@sveltejs/adapter-static` in SPA mode, which Cloudflare Pages can host. Current `@sveltejs/adapter-cloudflare` releases target Cloudflare Workers rather than Pages.

## Prerequisites

- Node.js 22.17 or later
- npm
- Docker, for local Supabase (`npx supabase start`)

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Start the local Supabase stack. The first run downloads Docker images.

   ```sh
   npx supabase start
   ```

   The command prints a local API URL and a publishable key. Those local values are for development only.

3. Copy the example env file and fill in the values from `npx supabase start`:

   ```sh
   cp .env.example .env.local
   ```

   ```sh
   PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
   PUBLIC_SUPABASE_PUBLISHABLE_KEY=...paste the local publishable key...
   PUBLIC_AUTH_STUB=true
   ```

   `PUBLIC_AUTH_STUB=true` enables a local-only sign-in stub. Leave it `false` in every deployed environment.

4. Start the app:

   ```sh
   npm run dev
   ```

   Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

5. To use MCP locally, serve the function in another terminal:

   ```sh
   npx supabase functions serve mcp --no-verify-jwt
   ```

   Local MCP URL: [http://127.0.0.1:54321/functions/v1/mcp](http://127.0.0.1:54321/functions/v1/mcp).

6. Sign in:

   - **Google:** enable the local Google provider as described below, then use **Sign in with Google**.
   - **Local stub, no Google credentials required:** with `PUBLIC_AUTH_STUB=true`, use **Continue as local coach**. The seeded account is `coach@localhost.test` / `local-dev-password`. **Continue as user without coach access** signs in `visitor@localhost.test`, who can authenticate but cannot read coaching data.

Reset the local database, including seed users, with:

```sh
npx supabase db reset
```

Stop Supabase with `npx supabase stop`.

## Environment variables

Copy [`.env.example`](.env.example). Do not commit `.env`, `.env.local`, or any secret.

| Variable                                  | Where it is used                   | Secret?                      | Purpose                                                                                    |
| ----------------------------------------- | ---------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------ |
| `PUBLIC_SUPABASE_URL`                     | Browser and Cloudflare Pages build | No                           | Supabase project URL                                                                       |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY`         | Browser and Cloudflare Pages build | No, but environment-specific | Supabase publishable (anon) key                                                            |
| `PUBLIC_AUTH_STUB`                        | Browser                            | No                           | Local stub sign-in. Must be unset or `false` in production                                 |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` | Local Supabase Auth only           | Yes                          | Google OAuth client ID for `npx supabase start`                                            |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`    | Local Supabase Auth only           | Yes                          | Google OAuth client secret for local Auth                                                  |
| `MCP_JWT_SECRET`                          | MCP Edge Function only             | Yes                          | JWT secret used to mint short-lived coach tokens after a personal access token is accepted |

Never put a Supabase secret key, service-role key, Google client secret, or Cloudflare API token in a `PUBLIC_` variable or in the frontend bundle.

Hosted Google client ID and secret belong in the Supabase dashboard, not in this repository.

## Checks

```sh
npm run lint
npm run check
npm test
npm run build
npx supabase test db
```

CI runs lint, type checking, unit tests, a production build, a browser-bundle secret scan, database migrations, and RLS tests on every pull request.

## Owner setup: Supabase, Google, and Cloudflare

These accounts and credentials cannot be created from this repository. The owner must create them.

### 1. Supabase projects

Create two projects if possible: one for development and one for production. Keep real client data only in production.

For each project:

1. Open **Project Settings → API** (or the Connect dialog) and copy the project URL and publishable key.
2. Open **Authentication → Providers**. Enable **Google**. Disable the Email provider before production use so Google is the only sign-in method.
3. Open **Authentication → URL configuration**:
   - Site URL: the deployed app origin, for example `https://trustmebro.pages.dev`
   - Redirect URLs: `https://<your-domain>/auth/callback`, plus `http://127.0.0.1:5173/auth/callback` and `http://localhost:5173/auth/callback` for local work against a hosted project
4. Apply migrations from this repo:

   ```sh
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```

Local development does not need a hosted project. Use `npx supabase start` instead.

### 2. Google OAuth client

1. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project.
2. Configure the Google Auth consent screen. Add the scopes `openid`, `.../auth/userinfo.email`, and `.../auth/userinfo.profile`.
3. Create an OAuth client of type **Web application**.
4. Authorized JavaScript origins:
   - `http://127.0.0.1:5173`
   - `http://localhost:5173`
   - the Cloudflare Pages production origin
   - preview origins if you want Google sign-in on preview deploys
5. Authorized redirect URIs:
   - hosted Supabase: `https://<project-ref>.supabase.co/auth/v1/callback`
   - local Supabase: `http://127.0.0.1:54321/auth/v1/callback`
6. Paste the client ID and client secret into the Supabase Google provider settings.
7. For local Google sign-in, export the same values before `npx supabase start`:

   ```sh
   export SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
   export SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
   npx supabase stop
   npx supabase start
   ```

Until those credentials exist, use the local stub. Google sign-in cannot be verified without a real Google OAuth client.

Phase 1 treats the first successful sign-in as coach onboarding and creates that user's workspace. Restrict who can sign in with the Google consent screen (Testing mode and test users) until a later allowlist exists.

### 3. Cloudflare Pages

1. In the Cloudflare dashboard, create a Pages project connected to this GitHub repository.
2. Build settings:
   - Framework preset: none, or a custom static build
   - Build command: `npm run build`
   - Build output directory: `build`
   - Root directory: `/`
   - Node.js version: 22
3. Set these Pages environment variables for Production and Preview:
   - `PUBLIC_SUPABASE_URL`
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `PUBLIC_AUTH_STUB=false`
4. Do **not** choose the default SvelteKit preset output directory `.svelte-kit/cloudflare`. This app builds static files to `build`.
5. Do not add a `wrangler.toml`: when one exists, Cloudflare Pages ignores the dashboard variables, so `PUBLIC_*` values would be missing from the build. Set build output and variables (Production and Preview) in the dashboard.

SPA routes use `@sveltejs/adapter-static` with `fallback: 'index.html'`. Cloudflare Pages serves `index.html` for unknown paths when the build has no `404.html`.

## App behavior in this foundation

- Default UI language is English, with a switch to Traditional Chinese in Settings.
- The coach signs in with Google, or with the local stub during development.
- After sign-in, Today lists confirmed sessions with Start session. Bottom navigation is Today, Sessions, Clients, Movements, and Settings.
- After sign-in, the coach can create/edit/archive client records, manage the bilingual movement library, import a Movements CSV, plan sessions from pattern slots, record client contraindications, log sets for confirmed sessions, and set a default currency (initial default TWD). Logging has Focus and All sets views, load and reps steppers, and no RPE field.
- New sessions default to 60 minutes and the slot order lower push, upper push, lower pull, upper pull or Power, then Core. Planned load and reps prefill from that client's latest logged result, or stay empty when there is no history.
- A session starts as a Draft and autosaves while the coach edits it. Confirm session marks it Confirmed. Only confirmed sessions belong on that day's list for running and logging. A confirmed session can still be edited.
- Logging stores actual sets separately from the plan. The coach can swap a movement or change load and reps during the session without editing the plan. A prefilled value is not a completed set until the coach taps Done.
- Group logging is movement-centric: one slot shows every athlete on that slot as a row, with planned and actual sets and a Done button per set. The coach moves between slots. An athlete with no row on a slot is omitted.
- Set logging saves to the device first, then syncs with an idempotency key. The screen shows saved locally, syncing, synced, or conflict. Conflicting edits keep both versions. Signing out warns about unsynced sets and clears cached coaching data for that account.
- `created_by_kind` records whether the coach or an agent created the session. Agent-created sessions start as drafts.
- Homework sessions are stored as homework so later Finish work can skip package consumption.
- New movements get an automatic `movement_id`. The create form asks for a required English name and an optional Traditional Chinese name.
- Every coach sees the shared default movement library (171 movements). Coaches can hide a default for themselves and later show it again. Defaults cannot be renamed, edited, or deleted. Custom movements stay in the coach catalog.
- Lists, selectors, and detail views show one name for the current UI language: Traditional Chinese uses `name_zh` and falls back to `name_en` when the Chinese name is empty; English uses `name_en`. Search still matches English, Chinese, and aliases in either language.
- Movement CSV import previews invalid rows and re-import changes before saving. Rows that include a `movement_id` keep it, so re-import matches on that id and does not create duplicates. Rows without a `movement_id` get a generated id.
- Screens are responsive: phone layouts keep large tap targets; desktop layouts use wider tables and list-plus-detail panes.
- Clients have no accounts in Phase 1. `clients.profile_id` stays nullable so Phase 2 can link an account later.
- Row Level Security keeps each coach inside their own workspace. An authenticated user without a coach row cannot read coaching data.
- Settings can create and revoke MCP access tokens. Agents use those tokens to read coaching data and to create or update draft sessions only.

## Connect an MCP client

1. Sign in as the coach and open **Settings**.
2. Create an agent access token and copy it. The raw token is shown once.
3. Point the MCP client at the remote Streamable HTTP URL and send the token as a bearer header.

Local URL: `http://127.0.0.1:54321/functions/v1/mcp`

Hosted URL: `https://<project-ref>.supabase.co/functions/v1/mcp`

Deploy the function with `npx supabase functions deploy mcp`. Set the function secret `MCP_JWT_SECRET` to the project's JWT secret if the Edge Runtime does not already provide it.

Example Cursor or Claude Desktop config:

```json
{
	"mcpServers": {
		"trustmebro": {
			"url": "http://127.0.0.1:54321/functions/v1/mcp",
			"headers": {
				"Authorization": "Bearer tmb_paste_the_settings_token_here"
			}
		}
	}
}
```

The agent can list clients, read contraindications and history, search movements, and create or update **draft** sessions. Only the coach can confirm a draft in the app. Revoke the token in Settings to stop access immediately.

MCP tools: `list_clients`, `get_client`, `get_client_history`, `search_movements`, `get_session`, `create_draft_session`, `update_draft_session`.

## Attribution

The default movement library includes names and aliases adapted from:

- [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense)
- [Open WOD Database](https://github.com/WodWiz/open-wod-db) (`data/`, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Credit: Open WOD Database, https://www.wodwiz.com/benchmarks (CC BY 4.0).

## Workflow

Every piece of work starts as a GitHub issue. One issue maps to one pull request where possible, and the pull request references the issue. Do not commit real client data, exported spreadsheets, or secrets.

## Future monetization

v1 is free for the initial coach and clients. The later direction is a monthly subscription paid by coaches; clients remain free.
