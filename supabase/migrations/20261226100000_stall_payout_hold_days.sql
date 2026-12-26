-- Records the payout hold length (in days) that was used when setting orders.release_at on a stall order.
-- Nullable, no default, no backfill: NULL on pre-change tracked orders means the legacy 2-day hold;
-- NULL on pre-change untracked orders means the legacy flat-dispatch rule (use delivery_allowance_days).
-- Safe to re-run; no table rewrite. Apply before code that reads or writes payout_hold_days goes live.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payout_hold_days integer
  CHECK (payout_hold_days IS NULL OR payout_hold_days BETWEEN 0 AND 60);

COMMENT ON COLUMN public.orders.payout_hold_days IS
  'Stall orders: hold days added after expected delivery (physical) or payment (digital) when release_at was set. NULL on pre-change rows (legacy 2-day tracked hold) or orders without a hold.';

COMMIT;