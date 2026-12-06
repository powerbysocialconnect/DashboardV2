# pixeocommerce-shopi

## How to test
- **Local PGlite migration dry-run (no Docker):** `npm run db:dryrun -- sql/migrations/<file>.sql` (stubs `auth` schema & roles only — CI is the real gate for Auth/PostgREST/Storage).
- **CI (GitHub Actions):** `.github/workflows/test.yml` runs on `chore/**`, `feat/**`, `fix/**`, and `pull_request` with `supabase start` -> `supabase db reset` (baseline + migrations + `*.checks.sql` + `seed.sql`) -> Playwright e2e (`tests/e2e/`).
- **Baseline cut-off:** `supabase/migrations/00000000000000_baseline.sql` was dumped from live `lsfyeemzwegsakcosmxa` on 2026-12-06 after `20261206_custom_storefront_content.sql` was applied (see cut-off comment at top of baseline).
- **Env:** Copy `.env.local.example` to `.env.local` (gitignored). Use local Supabase + Stripe **test mode** keys only; never point tests at live DB or live Stripe.
