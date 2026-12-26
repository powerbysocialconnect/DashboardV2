# PixeoCommerce Bookings — Core Design Note

**Status:** Revised for Sage re-review (Step 1)  
**Branch / Base:** `vera/bookings` (branched from `66724de4`, `vera/store-shopper-accounts`)  
**Owner:** Vera (core system) · **Review:** Sage · **UI / Mockups:** Iris & Diuse  
**Scope:** Production-grade appointment booking system for PixeoCommerce websites (salons, barbers, nails, brows, beauty, massage, tattoo, trainers, groomers). Wording across UI, APIs, and emails uses "website", "website owner", "visitors", and "clients" (never "store" or "shoppers").

---

## 1. Plan Gate & Launch Guardrails

- **A paid add-on, not a plan feature:** No plan includes bookings. An owner on a paid website plan buys the Bookings add-on for one website, monthly or yearly, on top of the plan. The founder has not set the price yet. The price comes only from the Stripe prices in `STRIPE_ADDON_BOOKINGS_MONTHLY` and `STRIPE_ADDON_BOOKINGS_YEARLY`. While one is empty, the server refuses that option and the page says so.
- **Websites only:** Online stores and stalls cannot buy it or be given it. This includes Website + Store + Blog, which is a store.
- **`website-bookings-blog` stays unsold:** `sellable: false` and `comingSoon: true` in `lib/billing/plans.ts`, no Stripe prices, no card on the plans page, and it does not switch bookings on.
- **Access:** `storeHasBookingsAddon(store)` in `lib/bookings/addon.ts`: a website whose `stores.bookings_addon_active` or `stores.bookings_addon_admin_grant` is true. Every owner write API, the public availability and booking APIs, `/book`, the Book link and the link picker check it on the server, plus site visibility (`getEffectiveState` / password unlock cookie).
- **Who can change it:** A database trigger lets only the server write the `bookings_addon_*` columns, so an owner cannot switch it on through the Supabase client. An admin can give one website the add-on for support or testing. That grant has its own column, never touches Stripe, and no webhook changes it.
- **Billing state:** Its own Stripe subscription, on its own Stripe customer, marked `metadata.pixeo_addon = "bookings"`. The code never copies an event's state: it reads the subscription from Stripe again and saves that, so repeated and late webhooks end in the right state. Only `active` and `trialing` count as paid; `past_due` does not. A second subscription for the same website is cancelled and refunded.
- **When it ends (cancelled, ended or failed payment):** No new bookings, and the Book link hides. Client manage links (`/book/manage/[token]` and its API) always allow viewing and cancelling, with the deposit refund that is due. Owners keep the calendar and clients to manage what exists. Pending refunds, the clean-up job and deposits already being paid still finish. Nothing is deleted, and turning it back on restores everything.
- **When the website plan ends:** The add-on stops renewing, so nobody keeps paying for a closed website. It renews again if the website comes back before the paid time is over.
- **Not in this version:** SMS sending, Google/Outlook two-way sync, memberships/packages, gift cards, waitlists, classes/events, multi-branch, tips. Data model leaves clean seams (`channel` on notifications, nullable future `location_id`) without exposing UI or buttons.
- **Vercel / infra:** `vercel.json` schedules the approved clean-up job (`GET /api/cron/bookings`) once a day at 06:00 UTC, authenticated with `CRON_SECRET`. No live DB changes, no live Stripe keys, no new PixeoCommerce fees.

---

## 2. Database Schema (Additive Migration)

Single additive migration under `supabase/migrations/<timestamp>_bookings_core.sql` with paired `.checks.sql` tested via `npm run db:dryrun` (PGlite with `@electric-sql/pglite/contrib/btree_gist` loaded in `scripts/pglite-db.mjs`) and against `pixeocommerce-test` only.

Requires:
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
```

### Multi-tenant Composite FK Integrity

Every tenant-scoped parent table (`booking_service_categories`, `booking_services`, `booking_service_addons`, `booking_staff`, `booking_clients`, `bookings`) defines `UNIQUE (store_id, id)`. All child/join foreign keys use composite `(store_id, <parent>_id)` references so a booking, service, add-on, staff member, or client can **never** link across two different websites at the database level.

### Tables

1. **`booking_settings`** (1 row per website, PK `store_id uuid REFERENCES public.stores(id) ON DELETE CASCADE`)
   - `enabled boolean NOT NULL DEFAULT false`
   - `timezone text NOT NULL DEFAULT 'Europe/London'` — validated IANA timezone (never relies on `stores.timezone`, which defaults to `'gmt'`).
   - `currency text NOT NULL DEFAULT 'GBP'` — 3-letter uppercase ISO code.
   - `min_notice_mins integer NOT NULL DEFAULT 120 CHECK (min_notice_mins >= 0)`
   - `max_advance_days integer NOT NULL DEFAULT 60 CHECK (max_advance_days BETWEEN 1 AND 365)`
   - `slot_step_mins integer NOT NULL DEFAULT 15 CHECK (slot_step_mins IN (5, 10, 15, 20, 30, 60))`
   - `approval_mode text NOT NULL DEFAULT 'instant' CHECK (approval_mode IN ('instant', 'manual'))`
   - `approval_expiry_hours integer NOT NULL DEFAULT 48 CHECK (approval_expiry_hours BETWEEN 1 AND 168)` — unanswered `pending_approval` requests auto-expire at `LEAST(now() + approval_expiry_hours, starts_at)` and refund in full.
   - `cancel_cutoff_hours integer NOT NULL DEFAULT 24 CHECK (cancel_cutoff_hours >= 0)`
   - `reschedule_cutoff_hours integer NOT NULL DEFAULT 24 CHECK (reschedule_cutoff_hours >= 0 AND reschedule_cutoff_hours >= cancel_cutoff_hours)`
   - `deposit_type text NOT NULL DEFAULT 'none' CHECK (deposit_type IN ('none', 'fixed', 'percent', 'full'))`
   - `deposit_value integer NOT NULL DEFAULT 0 CHECK (deposit_value >= 0)` — minor units when `'fixed'`, whole percent `1..100` when `'percent'`, `0` when `'none'`/`'full'`. Enforced via CHECK:
     - `(deposit_type = 'percent' AND deposit_value BETWEEN 1 AND 100) OR (deposit_type = 'fixed' AND deposit_value >= 50) OR (deposit_type IN ('none', 'full') AND deposit_value = 0)`
   - `hold_duration_mins integer NOT NULL DEFAULT 35 CHECK (hold_duration_mins BETWEEN 35 AND 60)` — minimum `35` guarantees Stripe Checkout's `expires_at >= now() + 30m` requirement still passes after DB round-trips, while keeping DB hold expiry and Stripe Checkout `expires_at` identical.
   - `reminder_hours_before integer DEFAULT 24 CHECK (reminder_hours_before IS NULL OR reminder_hours_before BETWEEN 1 AND 168)` — `NULL` disables reminders. Appointment reminders are not built and not offered in the owner UI (the approved daily clean-up job runs once a day, which is too rare for reminders).
   - `policy_text text NOT NULL DEFAULT ''`
   - `booking_page_intro text NOT NULL DEFAULT ''`
   - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`

2. **`booking_business_hours`** (weekly opening hours per website)
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6)` (0 = Sunday .. 6 = Saturday)
   - `is_closed boolean NOT NULL DEFAULT false`
   - `open_minute smallint CHECK (open_minute BETWEEN 0 AND 1439)`
   - `close_minute smallint CHECK (close_minute BETWEEN 1 AND 1440)`
   - `CHECK (is_closed = true OR (open_minute IS NOT NULL AND close_minute IS NOT NULL AND close_minute > open_minute))`
   - `UNIQUE (store_id, day_of_week)`
   - Hours past midnight: `close_minute = 1440` (`24:00`) on day `D` paired with `open_minute = 0` (`00:00`) on day `D+1` are merged seamlessly into a continuous UTC window by the availability engine.

3. **`booking_business_closures`** (closed days & holidays)
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `closure_date date NOT NULL` (local business date)
   - `reason text NOT NULL DEFAULT ''`
   - `UNIQUE (store_id, closure_date)`

4. **`booking_service_categories`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `name text NOT NULL`, `sort_order integer NOT NULL DEFAULT 0`, `created_at timestamptz NOT NULL DEFAULT now()`
   - `UNIQUE (store_id, id)`

5. **`booking_services`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `category_id uuid` — `FOREIGN KEY (store_id, category_id) REFERENCES booking_service_categories(store_id, id) ON DELETE SET NULL` (composite nullable FK; on category delete, sets `category_id = NULL` without altering `store_id` via `ON DELETE SET NULL (category_id)` in Postgres 15+!)
   - `name text NOT NULL`, `description text NOT NULL DEFAULT ''`, `image_url text`
   - `duration_mins integer NOT NULL CHECK (duration_mins BETWEEN 5 AND 720)`
   - `price_type text NOT NULL DEFAULT 'fixed' CHECK (price_type IN ('fixed', 'from', 'free'))`
   - `price_minor integer NOT NULL DEFAULT 0 CHECK (price_minor >= 0 AND (price_type <> 'free' OR price_minor = 0))`
   - `buffer_before_mins integer NOT NULL DEFAULT 0 CHECK (buffer_before_mins BETWEEN 0 AND 180)`
   - `buffer_after_mins integer NOT NULL DEFAULT 0 CHECK (buffer_after_mins BETWEEN 0 AND 180)`
   - `is_active boolean NOT NULL DEFAULT true`
   - `sort_order integer NOT NULL DEFAULT 0`
   - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`
   - `UNIQUE (store_id, id)`

6. **`booking_service_addons`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `service_id uuid NOT NULL` — `FOREIGN KEY (store_id, service_id) REFERENCES booking_services(store_id, id) ON DELETE CASCADE`
   - `name text NOT NULL`
   - `extra_duration_mins integer NOT NULL DEFAULT 0 CHECK (extra_duration_mins BETWEEN 0 AND 360)`
   - `extra_price_minor integer NOT NULL DEFAULT 0 CHECK (extra_price_minor >= 0)`
   - `is_active boolean NOT NULL DEFAULT true`
   - `sort_order integer NOT NULL DEFAULT 0`
   - `UNIQUE (store_id, id)`

7. **`booking_staff`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `name text NOT NULL`, `role text NOT NULL DEFAULT ''`, `bio text NOT NULL DEFAULT ''`, `avatar_url text`
   - `email text`
   - `is_active boolean NOT NULL DEFAULT true`
   - `is_default boolean NOT NULL DEFAULT false` — auto-created for solo businesses so a 1-person barber never sees "Team" steps unless they add a second person.
   - `sort_order integer NOT NULL DEFAULT 0`
   - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`
   - `UNIQUE (store_id, id)`

8. **`booking_staff_services`**
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `staff_id uuid NOT NULL`, `service_id uuid NOT NULL`
   - `FOREIGN KEY (store_id, staff_id) REFERENCES booking_staff(store_id, id) ON DELETE CASCADE`
   - `FOREIGN KEY (store_id, service_id) REFERENCES booking_services(store_id, id) ON DELETE CASCADE`
   - `price_minor_override integer CHECK (price_minor_override IS NULL OR price_minor_override >= 0)`
   - `duration_mins_override integer CHECK (duration_mins_override IS NULL OR duration_mins_override BETWEEN 5 AND 720)`
   - `PRIMARY KEY (staff_id, service_id)`

9. **`booking_staff_hours`** (weekly working intervals with breaks)
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `staff_id uuid NOT NULL` — `FOREIGN KEY (store_id, staff_id) REFERENCES booking_staff(store_id, id) ON DELETE CASCADE`
   - `day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6)`
   - `start_minute smallint NOT NULL CHECK (start_minute BETWEEN 0 AND 1439)`
   - `end_minute smallint NOT NULL CHECK (end_minute BETWEEN 1 AND 1440 AND end_minute > start_minute)`
   - Non-overlapping constraint: `EXCLUDE USING gist (staff_id WITH =, day_of_week WITH =, int4range(start_minute, end_minute, '[)') WITH &&)`

10. **`booking_staff_overrides`** (days off & one-off extra hours)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `staff_id uuid NOT NULL` — `FOREIGN KEY (store_id, staff_id) REFERENCES booking_staff(store_id, id) ON DELETE CASCADE`
    - `override_date date NOT NULL` (local business date)
    - `kind text NOT NULL CHECK (kind IN ('day_off', 'extra_hours'))`
    - `start_minute smallint CHECK (start_minute BETWEEN 0 AND 1439)`
    - `end_minute smallint CHECK (end_minute BETWEEN 1 AND 1440)`
    - `CHECK ((kind = 'day_off' AND start_minute IS NULL AND end_minute IS NULL) OR (kind = 'extra_hours' AND start_minute IS NOT NULL AND end_minute IS NOT NULL AND end_minute > start_minute))`
    - `note text NOT NULL DEFAULT ''`

11. **`booking_time_blocks`** (owner calendar ad-hoc blocks: lunch, training, errands)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `staff_id uuid NOT NULL` — `FOREIGN KEY (store_id, staff_id) REFERENCES booking_staff(store_id, id) ON DELETE CASCADE`
    - `starts_at timestamptz NOT NULL`, `ends_at timestamptz NOT NULL CHECK (ends_at > starts_at)`
    - `title text NOT NULL DEFAULT 'Blocked'`
    - `created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL`
    - `created_at timestamptz NOT NULL DEFAULT now()`

12. **`booking_clients`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `email text` (normalized lowercase; nullable for walk-in/phone without email)
    - `name text NOT NULL`, `phone text NOT NULL DEFAULT ''`
    - `private_notes text NOT NULL DEFAULT ''`
    - `user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL`
    - `anonymised_at timestamptz`
    - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`
    - `UNIQUE (store_id, id)`
    - Explicit partial unique index:
      ```sql
      CREATE UNIQUE INDEX booking_clients_store_email_uidx
        ON public.booking_clients (store_id, lower(email))
        WHERE email IS NOT NULL AND anonymised_at IS NULL;
      ```

13. **`bookings`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `reference text NOT NULL`, `UNIQUE (store_id, reference)`, `UNIQUE (store_id, id)`
    - `client_id uuid` — `FOREIGN KEY (store_id, client_id) REFERENCES booking_clients(store_id, id) ON DELETE SET NULL (client_id)`
    - `staff_id uuid NOT NULL` — `FOREIGN KEY (store_id, staff_id) REFERENCES booking_staff(store_id, id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED` (prevents a stray staff delete from erasing paid booking history, while `DELETE FROM public.stores` cascades both `booking_staff` and `bookings` cleanly at commit time — explicitly tested in `.checks.sql`; dashboard archives staff via `is_active = false`).
    - `service_id uuid` — `FOREIGN KEY (store_id, service_id) REFERENCES booking_services(store_id, id) ON DELETE SET NULL (service_id)`
    - `requested_any_staff boolean NOT NULL DEFAULT false`
    - `source text NOT NULL DEFAULT 'online' CHECK (source IN ('online', 'phone', 'walk_in'))`
    - **Time & overlap range:**
      - `original_starts_at timestamptz NOT NULL` — initial start time; kept unchanged on client reschedules (prevents cancel-cutoff dodging), and reset to `new_starts_at` on owner-initiated moves so moving a client later never punishes their free-cancellation window.
      - `starts_at timestamptz NOT NULL`
      - `ends_at timestamptz NOT NULL CHECK (ends_at > starts_at)`
      - `buffer_before_mins integer NOT NULL DEFAULT 0 CHECK (buffer_before_mins >= 0)`
      - `buffer_after_mins integer NOT NULL DEFAULT 0 CHECK (buffer_after_mins >= 0)`
      - `occupied_range tstzrange NOT NULL` — maintained by a `BEFORE INSERT OR UPDATE` trigger as `tstzrange(starts_at - (buffer_before_mins * interval '1 minute'), ends_at + (buffer_after_mins * interval '1 minute'), '[)')`.
      - `timezone_snapshot text NOT NULL`
      - `ics_sequence integer NOT NULL DEFAULT 0` — incremented on every reschedule or cancellation for RFC 5545 calendar updates.
    - **Immutable snapshots:**
      - `service_name_snapshot`, `service_price_type_snapshot`, `service_price_minor_snapshot`, `service_duration_mins_snapshot`
      - `addons_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb`
      - `staff_name_snapshot`, `client_name_snapshot`, `client_email_snapshot`, `client_phone_snapshot`
      - `policy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb`
    - **Money (all minor units):**
      - `currency text NOT NULL DEFAULT 'GBP'`
      - `total_price_minor`, `deposit_amount_minor`, `paid_amount_minor`, `refunded_amount_minor` (`integer NOT NULL DEFAULT 0 CHECK (... >= 0)`)
    - **State, holds & approval expiry:**
      - `status text NOT NULL CHECK (status IN ('held', 'pending_approval', 'confirmed', 'arrived', 'completed', 'no_show', 'cancelled', 'expired'))`
      - `payment_status text NOT NULL DEFAULT 'none' CHECK (payment_status IN ('none', 'unpaid', 'paid', 'partially_refunded', 'refunded', 'late_payment_refunded'))`
      - `hold_expires_at timestamptz`
      - `approval_expires_at timestamptz` — always computed as `LEAST(now() + (approval_expiry_hours * interval '1 hour'), starts_at)` so a request can never stay pending past the appointment start.
      - `created_ip_hash text` — SHA-256 hash of requester IP (with partial index on `status = 'held'`) for the per-IP live-hold cap; scrubbed on GDPR deletion and never exposed.
      - `stripe_checkout_session_id text`, `stripe_payment_intent_id text`
      - `paid_at timestamptz`, `cancelled_at timestamptz`
      - `cancelled_by text CHECK (cancelled_by IS NULL OR cancelled_by IN ('client', 'owner', 'system'))`
      - `cancellation_reason text NOT NULL DEFAULT ''`
      - `client_notes text NOT NULL DEFAULT ''`, `private_notes text NOT NULL DEFAULT ''`
    - **Manage link (derived HMAC, hash-only storage):**
      - `manage_token_version integer NOT NULL DEFAULT 1`
      - `manage_token_hash text UNIQUE` (SHA-256 hex of derived HMAC token; `NULL` once revoked/anonymised)
      - `manage_token_expires_at timestamptz` (initially `ends_at + 30 days`; extended to `new_ends_at + 30 days` on reschedule)
    - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`

14. **`booking_refunds`** (1 row per refund attempt — row `id` is Stripe's idempotency key)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `booking_id uuid NOT NULL` — `FOREIGN KEY (store_id, booking_id) REFERENCES bookings(store_id, id) ON DELETE CASCADE`
    - `amount_minor integer NOT NULL CHECK (amount_minor > 0)`
    - `kind text NOT NULL CHECK (kind IN ('client_cancel', 'owner_cancel', 'owner_decline', 'approval_expired', 'late_payment_auto', 'owner_manual'))`
    - `reason text NOT NULL DEFAULT ''`
    - `status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed'))`
    - `stripe_refund_id text UNIQUE`
    - `attempts integer NOT NULL DEFAULT 0`
    - `last_error text`
    - `created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL`
    - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`

15. **`booking_events`** (append-only audit history)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `booking_id uuid NOT NULL` — `FOREIGN KEY (store_id, booking_id) REFERENCES bookings(store_id, id) ON DELETE CASCADE`
    - `event_type text NOT NULL`
    - `actor_type text NOT NULL CHECK (actor_type IN ('visitor', 'owner', 'system', 'stripe'))`
    - `actor_id uuid`
    - `from_status text`, `to_status text`
    - `metadata jsonb NOT NULL DEFAULT '{}'::jsonb`
    - `created_at timestamptz NOT NULL DEFAULT now()`

16. **`booking_notifications`** (exact-once + retryable email delivery & future SMS seam)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `booking_id uuid NOT NULL` — `FOREIGN KEY (store_id, booking_id) REFERENCES bookings(store_id, id) ON DELETE CASCADE`
    - `channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'sms'))`
    - `notification_type text NOT NULL`
    - `dedup_key text NOT NULL`
    - `recipient text NOT NULL`
    - `status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed'))`
    - `retryable boolean NOT NULL DEFAULT false`
    - `attempts integer NOT NULL DEFAULT 0`
    - `lease_until timestamptz`
    - `next_retry_at timestamptz`
    - `provider_message_id text`
    - `last_error text`
    - `sent_at timestamptz`
    - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`
    - `UNIQUE (booking_id, channel, notification_type, dedup_key)`

---

## 3. Database-Level Overlap Protection & Unified Staff Locking

### Hard Postgres Exclusion Constraint

```sql
ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_staff_overlap
  EXCLUDE USING gist (
    staff_id WITH =,
    occupied_range WITH &&
  )
  WHERE (status IN ('held', 'pending_approval', 'confirmed', 'arrived'));
```

- Half-open range `[starts_at - buffer_before, ends_at + buffer_after)` maintained by a `BEFORE INSERT OR UPDATE` trigger ensures back-to-back appointments do not collide while any overlap (including buffers and live holds) raises SQLSTATE `23P01`.
- **Unified per-staff lock:** ALL mutations that touch a staff member's schedule — public booking/hold creation, owner manual add, booking move/resize, reopening `completed`/`no_show`, late-payment rebook, and `booking_time_blocks` create/move/resize — run inside a `SECURITY DEFINER` Postgres RPC that acquires `pg_advisory_xact_lock(hashtext('booking_staff:' || staff_id::text))` (and when moving between two staff members, locks `LEAST(old_staff_id, new_staff_id)` then `GREATEST(old_staff_id, new_staff_id)` to prevent deadlocks).
- Inside the lock, booking RPCs first sweep expired holds (`status = 'held' AND hold_expires_at <= now() -> 'expired'`), check `booking_time_blocks` overlap (for visitor bookings/reschedules), and then insert/update `bookings` (backed by `EXCLUDE USING gist`).
- **Time-block overlap check (`create_time_block_atomic` / `update_time_block_atomic`):** Inside the same per-staff advisory lock, sweeps expired holds and checks for any overlapping active booking (`status IN ('held', 'pending_approval', 'confirmed', 'arrived')` AND `occupied_range && tstzrange(p_starts_at, p_ends_at, '[)')`); if found, rejects with `409 TIME_BLOCK_CONFLICT` so a time block and an active booking can never land together.
- **RPC access control:** Every `SECURITY DEFINER` function sets `SET search_path = public, extensions, pg_temp;` and explicitly executes:
  ```sql
  REVOKE ALL ON FUNCTION public.<fn>(...) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.<fn>(...) TO service_role;
  ```
- **Real concurrency test:** Verified both in PGlite (`.checks.sql`) AND with two genuinely simultaneous requests against `pixeocommerce-test` (real multi-connection Postgres 17).

### "Anyone" Fair Staff Assignment & Owner Edge Cases
- On `staffId = 'any'`, server ranks eligible free staff for that UTC slot by fewest active bookings on that local business date → fewest booked minutes that day → `sort_order ASC, id ASC`. If a candidate hits `23P01` concurrently, tries the next free candidate before returning `409 SLOT_TAKEN` with nearest free slots (preserving form inputs).
- **Undo done / no-show:** Owner can revert `completed` or `no_show` back to `confirmed` via `reopen_booking_atomic`, which acquires the staff lock and re-validates against `EXCLUDE USING gist` and `booking_time_blocks`.
- **Deactivating staff / changing hours / closures:** Never deletes future bookings; API returns the count/list of affected future bookings so the owner can move or cancel them intentionally.

---

## 4. Booking States, Holds & Approval Expiry

```mermaid
stateDiagram-v2
  [*] --> held : Deposit required (hold_expires_at = +35m, matches Stripe expires_at)
  [*] --> pending_approval : No deposit + manual approval (approval_expires_at = LEAST(now+expiry, starts_at))
  [*] --> confirmed : No deposit + instant approval (or owner manual booking)

  held --> confirmed : Signed Stripe webhook + instant approval
  held --> pending_approval : Signed Stripe webhook + manual approval (approval_expires_at = LEAST(now+expiry, starts_at))
  held --> expired : Hold timeout / checkout.session.expired
  held --> cancelled : Client/owner cancels (expires Checkout session)

  expired --> confirmed : Late Stripe webhook & slot still free (instant)
  expired --> pending_approval : Late Stripe webhook & slot still free (manual)
  expired --> expired : Late Stripe webhook & slot taken -> auto-refund

  pending_approval --> confirmed : Owner approves
  pending_approval --> cancelled : Owner declines (full refund) or client cancels (full refund)
  pending_approval --> expired : approval_expires_at passed (full refund)

  confirmed --> arrived : Owner marks arrived
  confirmed --> completed : Owner marks done
  confirmed --> no_show : Owner marks no-show
  confirmed --> cancelled : Client or owner cancels

  arrived --> completed : Owner marks done
  completed --> confirmed : Owner undo (re-checks overlap)
  no_show --> confirmed : Owner undo (re-checks overlap)
```

---

## 5. Deposit, Stripe Connect, Webhooks & Refund Flow

Matches `app/api/headless/stores/[id]/checkout/route.ts` and `app/api/webhooks/stripe/route.ts`:

1. **Deposit calculation (server-only):**
   - `free` service or `deposit_type = 'none'` → `deposit_amount_minor = 0` → skips Stripe hold, goes straight to `confirmed` / `pending_approval`.
   - `fixed` → `Math.min(deposit_value, total_price_minor)`.
   - `percent` → `Math.round(total_price_minor * deposit_value / 100)` (for `price_type = 'from'`, applies to base price + selected add-ons; UI states deposit is based on starting price).
   - `full` → `total_price_minor`.
   - **Stripe minimum charge guard:** Per-currency minimum (e.g. `50` pence for GBP, `50` cents for USD/EUR). If a computed non-zero deposit is below the Stripe minimum, settings validation prevents it for fixed deposits, and at checkout time if a tiny percent deposit falls below minimum, server caps/refuses cleanly rather than calling Stripe with an invalid amount.
2. **Checkout Session creation:**
   - Direct charge on `store.stripe_account_id` (`{ stripeAccount, idempotencyKey: 'booking-checkout:' + booking.id }`), **0% PixeoCommerce fee** (no `application_fee_amount`).
   - `payment_method_types: ["card"]` (synchronous card settlement).
   - `hold_duration_mins` defaults to `35` (CHECK `35..60`), and Checkout Session sets `expires_at = Math.floor(hold_expires_at.getTime() / 1000)` — always above Stripe's 30-minute minimum even after DB round-trips, and expiring at the exact same timestamp as the DB hold. When releasing or cancelling a `'held'` booking early, server also calls `stripe.checkout.sessions.expire(session_id, { stripeAccount })` (best-effort).
   - Sets `metadata` on **both** the Checkout Session AND `payment_intent_data.metadata`:
     ```json
     { "type": "booking_deposit", "store_id": "<storeId>", "booking_id": "<bookingId>", "booking_reference": "<reference>" }
     ```
3. **Webhook handling (`POST /api/webhooks/stripe`):**
   - Branches `metadata.type === 'booking_deposit'` early in `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `charge.refunded` (also matching `charge.refunded` by `payment_intent` against `bookings.stripe_payment_intent_id`).
   - Verifies `event.account === store.stripe_account_id` and `session.payment_status === 'paid'`.
   - **Late / non-live payment recovery:** Acquires the same staff advisory lock + `SELECT ... FROM bookings WHERE id = $1 FOR UPDATE`:
     - Payment already recorded (`paid_at IS NOT NULL`, regardless of current `payment_status`) → idempotent no-op.
     - Live `'held'` (`hold_expires_at > now()`) → records `paid_amount_minor`, `paid_at`, `stripe_payment_intent_id`, `payment_status = 'paid'`, and confirms / moves to `pending_approval` (with `approval_expires_at = LEAST(now() + approval_expiry_hours, starts_at)`).
     - **Any `cancelled` booking (client OR owner) → never revives:** records `paid_amount_minor`, `paid_at`, `stripe_payment_intent_id` first (so the refund sum check passes), creates `booking_refunds (kind = 'late_payment_auto')`, calls Stripe refund, marks `payment_status = 'late_payment_refunded'` **only after Stripe confirms**, and emails both client and owner.
     - **`expired` or stale `held` (`hold_expires_at <= now()`) only →** attempts atomic rebook; if slot is free & unblocked, records payment and confirms/requests booking; if `23P01` or blocked, records `paid_amount_minor`, `paid_at`, `stripe_payment_intent_id` first, creates `booking_refunds (kind = 'late_payment_auto')`, calls Stripe refund, marks `payment_status = 'late_payment_refunded'` **only after Stripe confirms**, and emails both client and owner.
4. **Refunds (`booking_refunds`):**
   - Acquires `SELECT ... FROM bookings WHERE id = $1 FOR UPDATE`, verifies `SUM(amount_minor WHERE status IN ('pending', 'succeeded', 'failed')) + new_amount <= paid_amount_minor` (counting unresolved `'failed'` rows too so a timed-out Stripe call can never allow a second row with a new idempotency key to pay twice), and inserts the `booking_refunds` row.
   - Calls `stripe.refunds.create({ payment_intent, amount, reason, metadata: { booking_id: booking.id, booking_refund_id: refundRow.id } }, { stripeAccount, idempotencyKey: 'booking-refund:' + refundRow.id })` — two equal partial refunds get distinct row IDs and never collide.
   - If Stripe fails/times out, `booking_refunds.status = 'failed'` and `bookings.payment_status` stays unchanged until Stripe confirms. Retries always reuse the **same** `booking_refunds` row (`id` as idempotency key). If retrying more than 24h after creation (past Stripe's idempotency window), server first lists Stripe refunds on `payment_intent` and checks for `metadata.booking_refund_id === refundRow.id` before calling `stripe.refunds.create`.
   - **Cancel-cutoff dodge prevention:** Client free-cancellation refund eligibility is evaluated against `LEAST(original_starts_at, starts_at)` (and `reschedule_cutoff_hours >= cancel_cutoff_hours`). Owner moves reset `original_starts_at = new_starts_at` so moving a client later never punishes them; client reschedules keep `original_starts_at` unchanged. Client cancel during `pending_approval` is ALWAYS a full refund; owner decline or `approval_expires_at` expiry is ALWAYS a full refund.

---

## 6. Shared Availability Engine & Time Zones

Single pure module `lib/bookings/availability.ts` shared by public `/book`, owner calendar, and rescheduling.

- All instants stored as UTC `timestamptz`; local business schedules evaluated in `booking_settings.timezone` (validated IANA name) via pure `Intl.DateTimeFormat`.
- **UK March spring-forward:** Non-existent local times (`01:00–02:00`) are skipped cleanly; working day `09:00–17:00` yields 8 real hours (`08:00Z–16:00Z`).
- **UK October fall-back:** Working windows map to exact UTC bounds `[utcOpen, utcClose)` and slots step in real elapsed UTC minutes (`duration_mins` is always real elapsed time). For the repeated `01:00–02:00` hour, local wall-clock opening times anchor to the **first (BST `+01:00`) occurrence**, and displayed slot labels include `BST`/`GMT` when a day contains a DST transition.
- **Midnight crossing:** Contiguous windows (`D` ending `1440` + `D+1` starting `0`) are merged in UTC before generating candidate slots.
- Respects business hours, closures, staff weekly intervals (with breaks), `day_off` / `extra_hours`, service + per-staff duration override + add-ons + before/after buffers, active bookings + live holds + `booking_time_blocks`, `min_notice_mins`, `max_advance_days`, `slot_step_mins`, and `"Anyone"` union.
- **Per-day availability reason (`available` | `full` | `closed`), with unit tests:**
  - Availability responses include `days: [{ date: 'YYYY-MM-DD', reason: 'available' | 'full' | 'closed', slotCount: number }]` for every date in the requested range:
    - `'available'` — at least one bookable slot exists on that date.
    - `'closed'` — website is closed (`booking_business_hours.is_closed = true` or `booking_business_closures`), or no eligible staff work that date (no weekly staff hours or all eligible staff have `day_off`).
    - `'full'` — website and at least one eligible staff member are open that date, but 0 bookable slots remain after subtracting existing bookings, live holds, time blocks, and `min_notice_mins`.

---

## 7. Emails, Retry Leases & `.ics` Calendar Invites

- Uses `lib/email/resend.ts` (extended with optional `attachments`).
- **Retryable exact-once delivery (`booking_notifications`):**
  - Atomic claim inserts a new row (`status = 'pending'`, `lease_until = now() + 2 min`, `attempts = 1`) OR re-claims an existing row if `(status = 'failed' AND retryable = true AND attempts < 5 AND next_retry_at <= now())` OR `(status = 'pending' AND lease_until < now())`.
  - On success → `status = 'sent'`, `sent_at = now()`, `provider_message_id`.
  - On failure → `status = 'failed'`, `retryable = result.retryable`, exponential backoff `next_retry_at` (`2^attempts` min).
  - Resend `Idempotency-Key` is `booking:${notification.id}` (Resend retains keys for 24h; all 5 exponential-backoff retry attempts complete well within ~2h inside that 24h window so a crash after provider acceptance will not duplicate within the window; attempts past 24h are not auto-retried blindly).
- **`.ics` invites:**
  - Stable `UID: booking-<booking.id>@pixeocommerce.com`.
  - Confirmed: `METHOD:REQUEST`, `SEQUENCE:0`.
  - Moved: `METHOD:REQUEST`, `SEQUENCE:<booking.ics_sequence>` (incremented on each move).
  - Cancelled: `METHOD:CANCEL`, `STATUS:CANCELLED`, `SEQUENCE:<booking.ics_sequence>` (incremented on cancel).
- **Clean-up job & reminders:** The approved daily clean-up job (`GET /api/cron/bookings`, 06:00 UTC, authenticated with `CRON_SECRET`) first runs `sweepBookingsAddons` in its own `try/catch` (stopping renewal on websites whose plan ended on `pixeocommerce.com` or whose lane changed, without blocking the booking sweep on failure), then runs approval expiry sweeps (`approval_expires_at`), pending/retryable refund retries, and expiry email retries in batches of 25 within the 60s route budget (with a short in-run retry for temporary expiry-email errors while keeping the 23h claim window). Automated appointment reminders are **not** built, **not** sent by this job, and **not** offered in the owner UI.

---

## 8. Security, Anti-Abuse & UK GDPR

- **RLS on every `booking_*` table:** `ENABLE ROW LEVEL SECURITY` with **zero `anon`/`authenticated` policies** (deny all direct browser access). All reads/writes go through server routes using `createAdminClient()` after auth/token checks.
- **Derived manage links:** `HMAC-SHA256(BOOKING_MANAGE_TOKEN_SECRET, "booking-manage-token:" + bookingId + ":" + version)` (base64url, matching `lib/stalls/moneyRules.ts`). Only `manage_token_hash` (SHA-256 hex) is stored in DB. Transactional emails (confirmed, moved, cancelled) re-derive and verify against `manage_token_hash` before including the link. Moving a booking advances `manage_token_expires_at` to `new_ends_at + 30 days`.
- **Anti-abuse & client privacy:**
  - Per-IP and per-website sliding-window rate limits on public availability/booking/manage routes.
  - Cap live `'held'` bookings: max 2 per IP and max 2 per normalized email per website.
  - Hidden `pc_hp` honeypot field (never named `website`).
  - Public booking creation never overwrites an existing `booking_clients` record's name/phone/notes and never reveals whether an email already exists.
- **UK GDPR:**
  - `GET /api/dashboard/bookings/clients/[id]/export` exports full client profile + booking history as JSON.
  - `DELETE /api/dashboard/bookings/clients/[id]` scrubs PII across **all** tables in BOTH paths (hard-delete client row when no paid bookings; anonymise client row when financial records must stay):
    - `bookings`: `client_name_snapshot = 'Deleted client'`, `client_email_snapshot = NULL`, `client_phone_snapshot = ''`, `client_notes = ''`, `private_notes = ''`, `cancellation_reason = ''`, `created_ip_hash = NULL`, `manage_token_hash = NULL`, `manage_token_version = manage_token_version + 1`, `manage_token_expires_at = now()`.
    - `booking_notifications`: `recipient = '[redacted]'`.
    - `booking_events`: scrub PII keys in `metadata` (`{ "redacted": true }`).

---

## 9. Founder Decisions (Non-Blocking for Core Build)

1. What does the Bookings add-on cost, monthly and yearly?
2. What should happen to the add-on when the website plan ends? Built now: it stops renewing and stays paid until its end date. Other options: cancel it at once, or let it run and tell the owner.
3. Unlimited team members, or a cap? (Unlimited in v1.)

Decided: bookings is a paid add-on on every website plan, and the clean-up job runs once a day.

---

## 10. Launch Checklist (Final Push Only — Do Not Run Now)

1. **Clean-up job (`GET /api/cron/bookings`):** Approved and scheduled in `vercel.json` once a day at 06:00 UTC, authenticated with `CRON_SECRET`. It expires unanswered requests, retries pending/retryable refunds, and sends/retries expiry notices; it does **not** send appointment reminders.
2. **Database migrations:** Apply the bookings migrations, including `20261225200000_bookings_addon.sql`, to live **before** the code goes out, and only when the founder approves the launch batch. The website pages read the new columns.
3. **Prices:** Create the two live Stripe prices once the founder sets them, and fill in `STRIPE_ADDON_BOOKINGS_MONTHLY` and `STRIPE_ADDON_BOOKINGS_YEARLY`. Until then the add-on page says it is not on sale yet.
