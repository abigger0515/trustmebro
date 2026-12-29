# Local Supabase

This directory holds the local Auth/Postgres configuration, SQL migrations, seed data, and pgTAP tests.

```sh
npx supabase start
npx supabase db reset
npx supabase test db
npx supabase stop
```

Do not commit secrets. Google OAuth credentials for local Auth come from `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`.
