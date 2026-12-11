# How to preview PixeoCommerce locally (against `pixeocommerce-test`)

Preview runs DashboardV2 (`:3000`) and the Driptonia custom storefront (`:3001`) against the free cloud test database **`pixeocommerce-test`** (`cxxejzrxeqydygwxpalz`, `eu-west-2`), with no Docker required and zero writes to live.

## 1. Setup
Copy `.env.preview.local.example` to `.env.preview.local` (gitignored) and fill in the `pixeocommerce-test` keys from the OpenBot Vault (`PIXEOCOMMERCE_TEST_SUPABASE_ANON_KEY`, `PIXEOCOMMERCE_TEST_SUPABASE_SERVICE_ROLE_KEY`, `PIXEOCOMMERCE_TEST_DB_PASSWORD`).

## 2. Start preview
```bash
npm run preview
```
Both scripts (`preview` and `preview:reset`) refuse to run if the Supabase URL or DB connection string references the live project (`lsfyeemzwegsakcosmxa`).

## 3. Links to click through
- **Merchant / Admin Dashboard:** http://localhost:3000/login
- **Standard Store (`core` theme):** http://north-test.localhost:3000 (or http://localhost:3000/store/north-test)
- **Theme Previews (`core` & `glowing`):** http://localhost:3000/theme-preview/core and http://localhost:3000/theme-preview/glowing
- **Driptonia Custom Storefront:** http://localhost:3001/shop and http://localhost:3001/product/44444444-4444-4444-8444-444444444401

## 4. Test logins (stored in OpenBot Vault for `localhost`)
- **Super User (use this one):** `super@pixeocommerce.local` (Vault: `PixeoCommerce Local Super User`). One login for everything: platform admin (`/admin`) and owner of its own store `super-test` on the Premium Store plan (every theme unlocked; it starts on Core, so pick Beauty Klub in `/dashboard/theme` to apply it with its default sections), so `/dashboard/theme` and the theme editor work too. `preview:reset` creates it with the rest of `seed.sql`; `preview:copy-live` re-creates it after the copy; `npm run preview:super-user` re-applies just this user on its own (TEST only).
- **Platform Admin:** `admin@pixeocommerce.local` (Vault: `PixeoCommerce Local Admin`)
- **Store Owner:** `owner@pixeocommerce.local` (Vault: `PixeoCommerce Local Owner`)
- **Copied live-to-test logins (`preview:copy-live`):** Saved in `.env.preview.local` under `PIXEOCOMMERCE_TEST_LOGINS` (gitignored; contains the `admin-<n>@test.pixeocommerce.local` / `owner-<n>@test.pixeocommerce.local` emails and shared test password).

## 5. Reset test data after a live migration
```bash
npm run preview:reset
```
`preview:reset` drops and recreates all `public` tables on `cxxejzrxeqydygwxpalz` (never live) and re-applies migrations + `seed.sql` (uses `PIXEOCOMMERCE_TEST_DB_PASSWORD` from env or the OpenBot vault).
