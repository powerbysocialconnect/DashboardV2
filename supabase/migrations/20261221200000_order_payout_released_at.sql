-- PixeoCommerce Buying redesign — real completed timestamp for stall orders
-- Stores when a stall order's payout was released (auto-release or buyer confirmation)
-- so the buyer order tracker can show a real Completed date. Existing rows stay NULL
-- (never invented); the UI falls back to "Done" when no real timestamp exists.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payout_released_at timestamptz DEFAULT NULL;

COMMENT ON COLUMN public.orders.payout_released_at IS
  'Timestamp when stall payout moved to released (buyer confirmation or auto-release cron). NULL for historical rows without a recorded release time.';
