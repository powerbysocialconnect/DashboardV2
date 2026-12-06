# How to test locally (e2e)

Local only. The suite refuses to run unless `NEXT_PUBLIC_SUPABASE_URL` points at `localhost` / `127.0.0.1`, and never at the live project.

## Prerequisites
- Docker Desktop running, then the local Supabase stack (`npx supabase start`).
- Seeded DB from `supabase/seed.sql` (see `SEED_CONTRACT.md`).
- Dashboard on `http://localhost:3000` (`npm run dev:stack` starts it).

## Env (set in `.env.e2e`, never committed)
- `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (local anon key)
- `E2E_OWNER_PASSWORD`, `E2E_ADMIN_PASSWORD` (OpenBot Vault logins `PixeoCommerce Local Owner` / `PixeoCommerce Local Admin`)
- Optional: `E2E_DASHBOARD_URL` (default `http://localhost:3000`)

## Run
- `npm run test:e2e` runs the suite against the running stack.
- `npm run test:e2e:rehearsal` resets the local DB (baseline + all migrations), then runs the suite.

## Coverage
- `dashboard.spec.ts`: owner and admin sign-in, product add and edit, Storefront Content save.
- `security.spec.ts`: owner writes to protected store columns, `products.custom_content` and `store_custom_content` are rejected; owner's normal product save works; anon reads work; north-test cannot read Driptonia content.

Not yet covered: per-product override and inherit, storefront shop/product/cart at 1440 and 390 (Pixel), and the `.checks.sql` step.
