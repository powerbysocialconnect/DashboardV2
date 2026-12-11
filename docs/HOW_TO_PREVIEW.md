# How to preview PixeoCommerce locally (against `pixeocommerce-test`)

Preview runs DashboardV2 (`:3000`) and the Driptonia custom storefront (`:3001`) against the free cloud test database **`pixeocommerce-test`** (`cxxejzrxeqydygwxpalz`, `eu-west-2`), with no Docker required and zero writes to live.

## 1. Setup
Copy `.env.preview.local.example` to `.env.preview.local` (gitignored) and fill in the `pixeocommerce-test` keys from the OpenBot Vault (`PIXEOCOMMERCE_TEST_SUPABASE_ANON_KEY`, `PIXEOCOMMERCE_TEST_SUPABASE_SERVICE_ROLE_KEY`, `PIXEOCOMMERCE_TEST_DB_PASSWORD`).

## 2. Start preview
```bash
npm run preview
```
Both scripts (`preview` and `preview:reset`) refuse to run if the Supabase URL or DB connection string references the live project (`lsfyeemzwegsakcosmxa`).

- **Git worktrees with junctioned `node_modules`:** In a worktree whose `node_modules` is a junction to another folder, `next dev` (Turbopack) fails with `Could not find the Next.js package`. Start the dev server with webpack instead: `npx next dev --webpack -p <port>`.

## 3. Links to click through
- **Merchant / Admin Dashboard:** http://localhost:3000/login
- **Standard Store (`core` theme):** http://north-test.localhost:3000 (or http://localhost:3000/store/north-test)
- **Theme Previews (`core` & `glowing`):** http://localhost:3000/theme-preview/core and http://localhost:3000/theme-preview/glowing
- **Driptonia Custom Storefront:** http://localhost:3001/shop and http://localhost:3001/product/44444444-4444-4444-8444-444444444401

## 4. Sign in locally (default — one command, no password)
```bash
npm run preview:login
```
For a worktree preview running on another port or to jump straight to `/admin`:
```bash
npm run preview:login -- --port 5420 --to /dashboard
npm run preview:login -- --port 5420 --to /admin
```
- **How it works:** Reads `.env.preview.local`, refuses to run unless the Supabase URL is the TEST project (`cxxejzrxeqydygwxpalz`, never live `lsfyeemzwegsakcosmxa`), generates a single-use expiring magic link for `super@pixeocommerce.local` via the Supabase Admin API, and opens it in your default browser through `/auth/callback`. The link and token are never printed to logs or files.
- **Test accounts (fallback manual login):**
  - **Super User:** `super@pixeocommerce.local` — platform admin (`/admin`) and owner of `super-test` on the Premium Store plan (every theme unlocked; starts on Core so you can apply Beauty Klub in `/dashboard/theme`). `preview:reset` creates it with `seed.sql`; `preview:copy-live` re-creates it after the copy; `npm run preview:super-user` re-applies just this user (TEST only).
  - **Platform Admin:** `admin@pixeocommerce.local` (Vault: `PixeoCommerce Local Admin`)
  - **Store Owner:** `owner@pixeocommerce.local` (Vault: `PixeoCommerce Local Owner`)
  - **Copied live-to-test logins (`preview:copy-live`):** Saved in `.env.preview.local` under `PIXEOCOMMERCE_TEST_LOGINS` (gitignored; contains the `admin-<n>@test.pixeocommerce.local` / `owner-<n>@test.pixeocommerce.local` emails and shared test password).

## 5. Reset test data after a live migration
```bash
npm run preview:reset
```
`preview:reset` drops and recreates all `public` tables on `cxxejzrxeqydygwxpalz` (never live) and re-applies migrations + `seed.sql` (uses `PIXEOCOMMERCE_TEST_DB_PASSWORD` from env or the OpenBot vault).
