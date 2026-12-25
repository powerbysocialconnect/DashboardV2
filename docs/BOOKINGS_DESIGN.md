# PixeoCommerce Bookings — Core Design Note

**Status:** Draft for Sage review (Step 1)  
**Branch / Base:** `vera/bookings` (branched from `66724de4`, `vera/store-shopper-accounts`)  
**Owner:** Vera (core system) · **Review:** Sage · **UI / Mockups:** Iris & Diuse  
**Scope:** Production-grade appointment booking system for PixeoCommerce websites (salons, barbers, nails, brows, beauty, massage, tattoo, trainers, groomers). Wording across UI, APIs, and emails uses "website", "website owner", "visitors", and "clients" (never "store" or "shoppers").

---

## 1. Plan Gate & Launch Guardrails

- **Plan:** `website-bookings-blog` (£70/mo, £700/yr) gets `features.bookings: true` in `lib/billing/plans.ts`.
- **Unsellable until launch:** `website-bookings-blog` keeps `sellable: false` and `comingSoon: true`. No pricing page, checkout, or plan-change route can sell or switch to it.
- **`website-store-blog` (£89):** `features.bookings` stays `false` until the founder decides (non-blocking question #1).
- **Server enforcement:** Every dashboard booking API, public availability/booking API, and `/book` storefront route checks `planHasBookings(store.current_plan_name)` on the server via `lib/bookings/plan.ts` (mirroring `lib/blog/plan.ts`), plus site visibility (`getEffectiveState` / password unlock cookie).
- **Not in this version:** SMS sending, Google/Outlook two-way sync, memberships/packages, gift cards, waitlists, classes/events, multi-branch, tips. Data model leaves clean seams (e.g. `channel` on notifications, `location_id` nullable later) without exposing UI or buttons.
- **Vercel / infra:** No `vercel.json` cron changes in this branch, no live DB changes, no live Stripe keys, no new PixeoCommerce fees. Scheduled reminder/cleanup cron is tracked as a final-push launch step (see Section 10).

---

## 2. Database Schema (Additive Migration)

Single additive migration under `supabase/migrations/<timestamp>_bookings_core.sql` with paired `.checks.sql` tested via `npm run db:dryrun` (PGlite with `btree_gist`) and against `pixeocommerce-test` only.

Requires `CREATE EXTENSION IF NOT EXISTS btree_gist;` (supported on Supabase Postgres 17 and `@electric-sql/pglite/contrib/btree_gist`).

### Tables

1. **`booking_settings`** (1 row per website, PK `store_id uuid REFERENCES public.stores(id) ON DELETE CASCADE`)
   - `enabled boolean NOT NULL DEFAULT false`
   - `timezone text NOT NULL DEFAULT 'Europe/London'` — validated IANA timezone (never relies on `stores.timezone`, which defaults to `'gmt'`).
   - `currency text NOT NULL DEFAULT 'GBP'` — 3-letter uppercase ISO code.
   - `min_notice_mins integer NOT NULL DEFAULT 120 CHECK (min_notice_mins >= 0)`
   - `max_advance_days integer NOT NULL DEFAULT 60 CHECK (max_advance_days BETWEEN 1 AND 365)`
   - `slot_step_mins integer NOT NULL DEFAULT 15 CHECK (slot_step_mins IN (5, 10, 15, 20, 30, 60))`
   - `approval_mode text NOT NULL DEFAULT 'instant' CHECK (approval_mode IN ('instant', 'manual'))`
   - `cancel_cutoff_hours integer NOT NULL DEFAULT 24 CHECK (cancel_cutoff_hours >= 0)`
   - `reschedule_cutoff_hours integer NOT NULL DEFAULT 24 CHECK (reschedule_cutoff_hours >= 0)`
   - `deposit_type text NOT NULL DEFAULT 'none' CHECK (deposit_type IN ('none', 'fixed', 'percent', 'full'))`
   - `deposit_value integer NOT NULL DEFAULT 0 CHECK (deposit_value >= 0)` — minor units when `'fixed'`, whole percent `1..100` when `'percent'`, ignored when `'none'`/`'full'`.
   - `hold_duration_mins integer NOT NULL DEFAULT 30 CHECK (hold_duration_mins BETWEEN 30 AND 60)` — minimum `30` matches Stripe Checkout's 30-minute session minimum so the hold and Stripe session expire together.
   - `reminder_hours_before integer CHECK (reminder_hours_before IS NULL OR reminder_hours_before BETWEEN 1 AND 168)` — default `24`; `NULL` disables reminders. Not offered as active in owner UI until the scheduled job is enabled at launch (Section 10).
   - `policy_text text NOT NULL DEFAULT ''`
   - `booking_page_intro text NOT NULL DEFAULT ''`
   - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`

2. **`booking_business_hours`** (weekly opening hours per website)
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6)` (0 = Sunday .. 6 = Saturday)
   - `is_closed boolean NOT NULL DEFAULT false`
   - `open_minute smallint CHECK (open_minute BETWEEN 0 AND 1439)`
   - `close_minute smallint CHECK (close_minute BETWEEN 1 AND 1440 AND close_minute > open_minute)`
   - `UNIQUE (store_id, day_of_week)`

3. **`booking_business_closures`** (closed days & holidays)
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `closure_date date NOT NULL` (local business date)
   - `reason text NOT NULL DEFAULT ''`
   - `UNIQUE (store_id, closure_date)`

4. **`booking_service_categories`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `name text NOT NULL`, `sort_order integer NOT NULL DEFAULT 0`, `created_at timestamptz`

5. **`booking_services`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `category_id uuid REFERENCES public.booking_service_categories(id) ON DELETE SET NULL`
   - `name text NOT NULL`, `description text NOT NULL DEFAULT ''`, `image_url text`
   - `duration_mins integer NOT NULL CHECK (duration_mins BETWEEN 5 AND 720)`
   - `price_type text NOT NULL DEFAULT 'fixed' CHECK (price_type IN ('fixed', 'from', 'free'))`
   - `price_minor integer NOT NULL DEFAULT 0 CHECK (price_minor >= 0)` (must be `0` when `price_type = 'free'`)
   - `buffer_before_mins integer NOT NULL DEFAULT 0 CHECK (buffer_before_mins BETWEEN 0 AND 180)`
   - `buffer_after_mins integer NOT NULL DEFAULT 0 CHECK (buffer_after_mins BETWEEN 0 AND 180)`
   - `is_active boolean NOT NULL DEFAULT true`
   - `sort_order integer NOT NULL DEFAULT 0`
   - `created_at`, `updated_at timestamptz`

6. **`booking_service_addons`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `service_id uuid NOT NULL REFERENCES public.booking_services(id) ON DELETE CASCADE`
   - `name text NOT NULL`
   - `extra_duration_mins integer NOT NULL DEFAULT 0 CHECK (extra_duration_mins BETWEEN 0 AND 360)`
   - `extra_price_minor integer NOT NULL DEFAULT 0 CHECK (extra_price_minor >= 0)`
   - `is_active boolean NOT NULL DEFAULT true`
   - `sort_order integer NOT NULL DEFAULT 0`

7. **`booking_staff`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `name text NOT NULL`, `role text NOT NULL DEFAULT ''`, `bio text NOT NULL DEFAULT ''`, `avatar_url text`
   - `email text` (optional staff alert email later)
   - `is_active boolean NOT NULL DEFAULT true`
   - `is_default boolean NOT NULL DEFAULT false` — auto-created for solo businesses so a 1-person barber never sees "Team" steps unless they add a second person.
   - `sort_order integer NOT NULL DEFAULT 0`
   - `created_at`, `updated_at timestamptz`

8. **`booking_staff_services`** (which services each team member performs + optional per-person overrides)
   - `staff_id uuid NOT NULL REFERENCES public.booking_staff(id) ON DELETE CASCADE`
   - `service_id uuid NOT NULL REFERENCES public.booking_services(id) ON DELETE CASCADE`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `price_minor_override integer CHECK (price_minor_override IS NULL OR price_minor_override >= 0)`
   - `duration_mins_override integer CHECK (duration_mins_override IS NULL OR duration_mins_override BETWEEN 5 AND 720)`
   - `PRIMARY KEY (staff_id, service_id)`

9. **`booking_staff_hours`** (weekly working intervals with breaks — multiple intervals per day = breaks)
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
   - `staff_id uuid NOT NULL REFERENCES public.booking_staff(id) ON DELETE CASCADE`
   - `day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6)`
   - `start_minute smallint NOT NULL CHECK (start_minute BETWEEN 0 AND 1439)`
   - `end_minute smallint NOT NULL CHECK (end_minute BETWEEN 1 AND 1440 AND end_minute > start_minute)`
   - Example: `09:00–13:00` and `14:00–18:00` on Monday naturally represents a 1-hour lunch break.

10. **`booking_staff_overrides`** (days off & one-off extra hours)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `staff_id uuid NOT NULL REFERENCES public.booking_staff(id) ON DELETE CASCADE`
    - `override_date date NOT NULL` (local business date)
    - `kind text NOT NULL CHECK (kind IN ('day_off', 'extra_hours'))`
    - `start_minute smallint`, `end_minute smallint` (required when `kind = 'extra_hours'`, `NULL` when `kind = 'day_off'`)
    - `note text NOT NULL DEFAULT ''`

11. **`booking_time_blocks`** (owner calendar ad-hoc blocks: lunch, training, errands)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `staff_id uuid NOT NULL REFERENCES public.booking_staff(id) ON DELETE CASCADE`
    - `starts_at timestamptz NOT NULL`, `ends_at timestamptz NOT NULL CHECK (ends_at > starts_at)`
    - `title text NOT NULL DEFAULT 'Blocked'`
    - `created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL`
    - `created_at timestamptz NOT NULL DEFAULT now()`

12. **`booking_clients`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `email text` (normalized lowercase; nullable for walk-in/phone bookings without email)
    - `name text NOT NULL`, `phone text NOT NULL DEFAULT ''`
    - `private_notes text NOT NULL DEFAULT ''`
    - `user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL` — optional seam for future shopper-account booking list.
    - `anonymised_at timestamptz`
    - `created_at`, `updated_at timestamptz`
    - Partial unique index: `UNIQUE (store_id, lower(email)) WHERE email IS NOT NULL AND anonymised_at IS NULL`

13. **`bookings`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `reference text NOT NULL` — short human-readable code (e.g. `BK-7F3K2P`), `UNIQUE (store_id, reference)`.
    - `client_id uuid REFERENCES public.booking_clients(id) ON DELETE SET NULL`
    - `staff_id uuid REFERENCES public.booking_staff(id) ON DELETE SET NULL` — nullable on delete so `DELETE FROM public.stores` cascades cleanly regardless of FK order (`booking_staff` and `bookings` both cascade from `stores`; `ON DELETE RESTRICT` would fail website deletion when `booking_staff` cascades first). All booking RPCs require a non-null `staff_id`, staff deletion in the dashboard refuses removing a team member with active bookings (soft-deactivate instead), and `.checks.sql` explicitly tests deleting a website with active bookings.
    - `service_id uuid REFERENCES public.booking_services(id) ON DELETE SET NULL`
    - `requested_any_staff boolean NOT NULL DEFAULT false`
    - `source text NOT NULL DEFAULT 'online' CHECK (source IN ('online', 'phone', 'walk_in'))`
    - **Time & overlap range:**
      - `starts_at timestamptz NOT NULL`
      - `ends_at timestamptz NOT NULL CHECK (ends_at > starts_at)`
      - `buffer_before_mins integer NOT NULL DEFAULT 0 CHECK (buffer_before_mins >= 0)`
      - `buffer_after_mins integer NOT NULL DEFAULT 0 CHECK (buffer_after_mins >= 0)`
      - `occupied_range tstzrange NOT NULL` — maintained automatically by a `BEFORE INSERT OR UPDATE` trigger as `tstzrange(starts_at - (buffer_before_mins * interval '1 minute'), ends_at + (buffer_after_mins * interval '1 minute'), '[)')`.
      - `timezone_snapshot text NOT NULL` — business IANA timezone at booking time.
    - **Immutable snapshots (edits to services/staff never alter past bookings):**
      - `service_name_snapshot text NOT NULL`
      - `service_price_type_snapshot text NOT NULL`
      - `service_price_minor_snapshot integer NOT NULL CHECK (service_price_minor_snapshot >= 0)`
      - `service_duration_mins_snapshot integer NOT NULL CHECK (service_duration_mins_snapshot > 0)`
      - `addons_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb`
      - `staff_name_snapshot text NOT NULL`
      - `client_name_snapshot text NOT NULL`
      - `client_email_snapshot text`
      - `client_phone_snapshot text NOT NULL DEFAULT ''`
      - `policy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb` — `{ cancel_cutoff_hours, reschedule_cutoff_hours, policy_text }`
    - **Money (all minor units):**
      - `currency text NOT NULL DEFAULT 'GBP'`
      - `total_price_minor integer NOT NULL CHECK (total_price_minor >= 0)`
      - `deposit_amount_minor integer NOT NULL DEFAULT 0 CHECK (deposit_amount_minor >= 0)`
      - `paid_amount_minor integer NOT NULL DEFAULT 0 CHECK (paid_amount_minor >= 0)`
      - `refunded_amount_minor integer NOT NULL DEFAULT 0 CHECK (refunded_amount_minor >= 0)`
    - **State & holds:**
      - `status text NOT NULL CHECK (status IN ('held', 'pending_approval', 'confirmed', 'arrived', 'completed', 'no_show', 'cancelled', 'expired'))`
      - `payment_status text NOT NULL DEFAULT 'none' CHECK (payment_status IN ('none', 'unpaid', 'paid', 'refund_pending', 'partially_refunded', 'refunded', 'late_payment_refunded'))`
      - `hold_expires_at timestamptz`
      - `stripe_checkout_session_id text`
      - `stripe_payment_intent_id text`
      - `stripe_refund_id text`
      - `paid_at timestamptz`
      - `cancelled_at timestamptz`
      - `cancelled_by text CHECK (cancelled_by IS NULL OR cancelled_by IN ('client', 'owner', 'system'))`
      - `cancellation_reason text NOT NULL DEFAULT ''`
      - `client_notes text NOT NULL DEFAULT ''`
      - `private_notes text NOT NULL DEFAULT ''`
    - **Manage link (hashed, expiring):**
      - `manage_token_hash text UNIQUE` (SHA-256 hex of 32-byte random token)
      - `manage_token_expires_at timestamptz`
    - `created_at`, `updated_at timestamptz NOT NULL DEFAULT now()`

14. **`booking_events`** (append-only audit history)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `event_type text NOT NULL` (`created`, `hold_created`, `payment_confirmed`, `late_payment_auto_refunded`, `approved`, `rescheduled`, `status_changed`, `cancelled`, `refunded`, `note_updated`, `expired`)
    - `actor_type text NOT NULL CHECK (actor_type IN ('visitor', 'owner', 'system', 'stripe'))`
    - `actor_id uuid` (nullable `auth.users.id` for owners)
    - `from_status text`, `to_status text`
    - `metadata jsonb NOT NULL DEFAULT '{}'::jsonb`
    - `created_at timestamptz NOT NULL DEFAULT now()`

15. **`booking_notifications`** (exact-once email dedup & future SMS seam)
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE`
    - `booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE`
    - `channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'sms'))`
    - `notification_type text NOT NULL` (`requested`, `confirmed`, `moved`, `cancelled`, `reminder`, `owner_new`, `owner_changed`, `late_payment_refunded_client`, `late_payment_refunded_owner`)
    - `dedup_key text NOT NULL` (e.g. `'initial'`, `'event:<booking_event_id>'`, `'reminder:<starts_at_iso>'`)
    - `recipient text NOT NULL`
    - `status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed'))`
    - `provider_message_id text`
    - `error_message text`
    - `sent_at timestamptz`
    - `created_at timestamptz NOT NULL DEFAULT now()`
    - `UNIQUE (booking_id, channel, notification_type, dedup_key)`

---

## 3. Database-Level Overlap Protection & Concurrency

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

Why this works and cannot be bypassed:
- Half-open range `[starts_at - buffer_before, ends_at + buffer_after)` ensures back-to-back appointments (e.g. `10:00–11:00` and `11:00–12:00` with 0 buffer) do **not** collide, while any overlap (including clean-up buffers and live holds) raises Postgres SQLSTATE `23P01` (`exclusion_violation`).
- A `BEFORE INSERT OR UPDATE` trigger computes `occupied_range` from `starts_at`, `ends_at`, `buffer_before_mins`, `buffer_after_mins` so no caller can write a stale range.
- **Expired hold handling:** Because Postgres forbids `now()` in partial index predicates, our atomic SQL RPC (`public.create_booking_atomic` / `public.reschedule_booking_atomic`) first acquires `pg_advisory_xact_lock(hashtext('booking_staff:' || p_staff_id::text))`, transitions any expired holds (`status = 'held' AND hold_expires_at <= now()`) for that staff member to `'expired'`, checks `booking_time_blocks` for overlap, and then inserts/updates `bookings`. Even if two requests hit at the exact same microsecond, the advisory lock serialises per staff member and the `EXCLUDE USING gist` constraint is an unbreakable database-level guarantee.
- **Time-block concurrency (`booking_time_blocks`):** Because `booking_time_blocks` is a separate table outside `bookings_no_staff_overlap`, all inserts and moves go through atomic SQL RPCs (`public.create_time_block_atomic` / `public.update_time_block_atomic`) that acquire the **exact same per-staff advisory lock** `pg_advisory_xact_lock(hashtext('booking_staff:' || p_staff_id::text))`, expire stale holds, verify no overlapping active booking (`status IN ('held', 'pending_approval', 'confirmed', 'arrived')` and `occupied_range && tstzrange(p_starts_at, p_ends_at, '[)')`), and otherwise return `409 TIME_BLOCK_CONFLICT`. A time block and an active booking can never land together.
- **No-show / completed / cancelled / expired** rows fall out of the `WHERE` predicate and immediately free the slot.

### "Anyone" Fair Staff Assignment
1. Availability engine computes free slots across all active staff eligible for the chosen service.
2. On booking submission with `staffId = 'any'`, the server ranks eligible free staff for that exact UTC slot by:
   - Fewest active bookings (`held`, `pending_approval`, `confirmed`, `arrived`) on that local business date
   - Tie-break 1: fewest total booked minutes that day
   - Tie-break 2: `sort_order ASC, id ASC`
3. Attempts `create_booking_atomic` on the top candidate; if `23P01` occurs concurrently, tries the next free candidate before returning `409 SLOT_TAKEN` with the nearest available slots (and preserving the visitor's form inputs).

---

## 4. Booking States & Holds

```mermaid
stateDiagram-v2
  [*] --> held : Deposit required (hold_expires_at = +30m, matches Stripe expires_at)
  [*] --> pending_approval : No deposit + manual approval
  [*] --> confirmed : No deposit + instant approval (or owner manual booking)

  held --> confirmed : Signed Stripe webhook + instant approval
  held --> pending_approval : Signed Stripe webhook + manual approval
  held --> expired : Hold timeout / checkout.session.expired
  held --> cancelled : Client abandons / owner cancels

  expired --> confirmed : Late Stripe webhook & slot still free (instant)
  expired --> pending_approval : Late Stripe webhook & slot still free (manual)
  expired --> expired : Late Stripe webhook & slot taken -> auto-refund

  pending_approval --> confirmed : Owner approves
  pending_approval --> cancelled : Owner declines or client cancels

  confirmed --> arrived : Owner marks arrived
  confirmed --> completed : Owner marks done
  confirmed --> no_show : Owner marks no-show
  confirmed --> cancelled : Client or owner cancels

  arrived --> completed : Owner marks done
```

- **Hold expiry (aligned with Stripe):** Default `30 minutes` (`hold_duration_mins`, range `30..60`). Stripe Checkout's `expires_at` is set to the exact same timestamp as `hold_expires_at`, so Stripe stops accepting payment when the hold ends (no 15m vs 30m mismatch). If a held booking is cancelled early, we also call `stripe.checkout.sessions.expire` best-effort. Expired holds are cleared lazily inside availability reads & booking/time-block RPCs, by Stripe's `checkout.session.expired` webhook, and by `POST /api/cron/bookings` once scheduled at launch. The late-payment auto-refund remains in place as a safety net.
- **Rescheduling:** Moves `starts_at`/`ends_at` (and optionally `staff_id`) atomically via `reschedule_booking_atomic`, subject to `reschedule_cutoff_hours` for clients (owners can override) and re-checked against `EXCLUDE USING gist` and `booking_time_blocks`.

---

## 5. Deposit, Stripe Connect & Refund Flow

Matches existing PixeoCommerce Store checkout (`app/api/headless/stores/[id]/checkout/route.ts` and `app/api/webhooks/stripe/route.ts`):

1. **Direct charges on owner's connected Stripe account:**
   - Server verifies `store.stripe_account_id` is connected and charges-enabled when a deposit is configured. If not connected, refuses online deposit bookings with an honest message (never silently skips deposit or fakes payment).
   - Server computes `total_price_minor` and `deposit_amount_minor` from DB rows (`fixed`, `percent` rounded with `Math.round`, or `full`).
   - Creates `bookings` row in `status = 'held', payment_status = 'unpaid', hold_expires_at = now() + hold_duration_mins` (default 30 minutes).
   - Creates Stripe Checkout Session with `{ stripeAccount: store.stripe_account_id, idempotencyKey: 'booking-checkout:' + booking.id }`, **no `application_fee_amount`** (0% PixeoCommerce fee), `expires_at = floor(hold_expires_at / 1000)` (exact match with the DB hold, >= Stripe's 30-minute minimum), and metadata:
     ```json
     {
       "type": "booking_deposit",
       "store_id": "<storeId>",
       "booking_id": "<bookingId>",
       "booking_reference": "<reference>"
     }
     ```
2. **Webhook confirmation (`POST /api/webhooks/stripe`):**
   - Already verifies signature and claims `dashboard:<event.id>` in `stripe_webhook_events`.
   - Handles `checkout.session.completed` (`metadata.type === 'booking_deposit'`), `checkout.session.expired`, and `charge.refunded`.
   - Verifies `event.account === store.stripe_account_id` and `session.payment_status === 'paid'`.
   - Safe to receive twice or out of order: checks `payment_status === 'paid'` first (idempotent no-op).
   - **Late payment after hold expiry:** If `status === 'expired'` or `hold_expires_at <= now()`, attempts atomic rebook in DB. If slot is still free → confirms/requests booking and marks `paid`. If `23P01` or blocked → marks `payment_status = 'late_payment_refunded'`, issues automatic full refund via `stripe.refunds.create({ payment_intent }, { stripeAccount, idempotencyKey: 'booking-late-refund:' + booking.id })`, logs `booking_events`, and emails both client and owner.
3. **Cancellations & Refunds:**
   - Client manage page shows the exact refund amount before they confirm cancellation:
     - Inside free-cancellation window (`starts_at - now() >= policy_snapshot.cancel_cutoff_hours`) → full deposit refund.
     - Past cutoff → £0 refund (clearly shown before they click Cancel).
   - Owner cancellation always offers full refund / partial refund / no refund.
   - Atomic DB guard (`UPDATE bookings SET payment_status = 'refund_pending' WHERE id = $1 AND payment_status IN ('paid', 'partially_refunded')`) + Stripe `idempotencyKey: 'booking-refund:' + booking.id + ':' + refundAmountMinor` ensures a refund can never go out twice.

---

## 6. Shared Availability Engine & Time Zones

Single pure module `lib/bookings/availability.ts` used by:
- Public `/api/storefront/bookings/availability`
- Owner calendar & manual booking checks
- Reschedule slot picker

**Rules:**
- All stored instants are UTC (`timestamptz`); business hours, closures, breaks, and staff overrides are evaluated in the website's IANA `timezone` using pure `Intl.DateTimeFormat` offset resolution.
- Handles:
  - UK spring-forward (March, 01:00→02:00 non-existent local hour skipped cleanly)
  - UK autumn fall-back (October, 01:00–02:00 repeated hour resolved deterministically)
  - Non-UK IANA time zones (e.g. `America/New_York`, `Australia/Sydney`, `Europe/Warsaw`)
  - Midnight-spanning slots & adjacent-day boundaries
  - Business hours intersected with staff weekly hours (with breaks), overridden by business closures, staff `day_off`, and staff `extra_hours`
  - Service duration + per-staff duration override + selected add-ons + `buffer_before_mins` + `buffer_after_mins`
  - Existing active bookings (`confirmed`, `pending_approval`, `arrived`, live `held` where `hold_expires_at > now`) and `booking_time_blocks`
  - `min_notice_mins`, `max_advance_days`, `slot_step_mins`, and `"Anyone"` union across eligible staff.
- **Per-day availability reason (`available` | `full` | `closed`):**
  - Availability responses include a `days` summary for every date in the requested range, each with `{ date: 'YYYY-MM-DD', reason: 'available' | 'full' | 'closed', slotCount: number }`:
    - `'available'` — at least one bookable slot exists on that date.
    - `'closed'` — website is closed (`booking_business_hours.is_closed = true` or `booking_business_closures`), or no eligible staff work that date (no weekly staff hours or all eligible staff have `day_off`).
    - `'full'` — website and at least one eligible staff member are open that date, but 0 bookable slots remain after subtracting existing bookings, live holds, time blocks, and `min_notice_mins`.

---

## 7. Emails & Calendar Invites

- Uses existing `lib/email/resend.ts` (extended with optional `attachments` support for `appointment.ics`, RFC 5545 UTC `VEVENT` with summary, location/website, description, and manage URL).
- Exact-once delivery: every send first claims a unique row in `booking_notifications (booking_id, channel, notification_type, dedup_key)` via `ON CONFLICT DO NOTHING RETURNING id`, then calls Resend with `Idempotency-Key: booking:<notification_id>`.
- Emails sent:
  - Client: requested (manual approval), confirmed (with `.ics`), moved (with updated `.ics`), cancelled (with refund summary if applicable), reminder (`reminder_hours_before`, active only after the launch cron is added), late-payment auto-refund.
  - Owner: new booking/request, client move/cancel, late-payment auto-refund.
- **Reminders gating:** Because no `vercel.json` cron is added before launch, reminder emails are **not** offered as working in the owner UI yet (the endpoint `POST /api/cron/bookings` is implemented and unit/integration tested locally, and enabled in UI only when the launch cron is added).
- SMS seam: `channel` column + `NotificationSender` interface in `lib/bookings/notifications.ts`; no SMS provider or UI in v1.

---

## 8. Security & UK GDPR Rules

- **RLS on every `booking_*` table:** `ENABLE ROW LEVEL SECURITY` with **zero `anon`/`authenticated` policies** (deny all direct browser access). All reads and writes go through Next.js API routes using `createAdminClient()` after explicit server-side auth/token checks.
- **No client/booking leakage:** Public endpoints return only active services, active staff public profiles, business timezone/policy, and free slot timestamps. Visitors can never query `booking_clients` or other bookings.
- **Manage links:** 256-bit random token (`base64url`), stored only as SHA-256 hash (`manage_token_hash`), expires 30 days after `ends_at`, invalidated on GDPR anonymisation.
- **Anti-abuse:** Per-IP + per-website rate limits on public availability/booking/manage routes; hidden `pc_hp` honeypot field (never named `website`); strict Zod validation on every route.
- **UK GDPR:**
  - `GET /api/dashboard/bookings/clients/[id]/export` returns full client JSON + their booking history.
  - `DELETE /api/dashboard/bookings/clients/[id]` deletes the client if they have no paid bookings, or anonymises PII (`name = 'Deleted client'`, `email = NULL`, `phone = ''`, `private_notes = ''`, `anonymised_at = now()`) on `booking_clients` and booking snapshots while preserving financial/deposit records for UK accounting and revoking all `manage_token_hash` values.

---

## 9. Routes & Theme Integration

- **Public pages:**
  - `/book` (`app/store/[subdomain]/book/page.tsx`) — full visitor booking flow (Service + add-ons → Person or "Anyone" → Day & time → Details → Deposit/Confirm)
  - `/book/manage/[token]` (`app/store/[subdomain]/book/manage/[token]/page.tsx`) — view booking, download `.ics`, reschedule, or cancel with live refund preview.
- **Editable theme section:** Reusable `BookingSection` + Book button compatible with website themes and click-to-select in the Theme Editor (sample services/team shown clearly as samples in demo/editor only, never on live websites).
- **Dashboard pages (`/dashboard/bookings`):** Calendar (day/week per-staff columns on desktop, agenda list on mobile), Bookings list & history drawer, Services & add-ons, Team & hours (simplified for 1-person businesses), Clients (with GDPR export/delete), Rules & hours. Plain functional UI first; do not match Iris's day-and-time mockup until Diuse confirms founder approval.

---

## 10. Launch Checklist (Final Push Only — Do Not Run Now)

1. **Scheduled job for reminders & hold sweep:** Add a scheduled cron entry calling `POST /api/cron/bookings` (authenticated with `CRON_SECRET`) on the final launch push, then expose the automatic reminder setting in the owner Rules & hours UI so reminders are never offered as working before the job exists.
2. **Database migration:** Apply `supabase/migrations/<timestamp>_bookings_core.sql` to live only when approved by the founder for the launch batch.
3. **Plan availability:** Flip `website-bookings-blog` `sellable: true` / `comingSoon: false` only when the founder approves going live.

---

## 11. Open Questions (Non-Blocking)

1. Should `website-store-blog` (£89) also enable `features.bookings: true`? (Kept `false` for now per brief.)
2. Is there a team-member limit on `website-bookings-blog` (£70), or unlimited staff included? (No hard cap enforced in v1; easy to add a plan cap field later.)
