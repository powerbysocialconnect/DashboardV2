-- A stall order whose bank dispute was lost is finished. payout_status stays 'disputed', so every payout and
-- refund block stays as it was; this column says which dispute took the money, and tells lost from open.
-- Apply BEFORE the dashboard code that reads it (that code selects the column). Additive, no backfill:
-- orders lost before this stay shown as open until charge.dispute.closed is resent from Stripe for them.
-- dispute_prior_state keeps the payout status and problem flag a dispute interrupted, so a dispute that ends
-- without a loss puts them back. Orders already disputed have none and are frozen for a person instead.
-- Owners cannot write either column: orders has no update policy for them.
-- Roll back (after rolling the code back):
--   ALTER TABLE public.orders DROP COLUMN IF EXISTS lost_dispute_id, DROP COLUMN IF EXISTS dispute_prior_state;

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS lost_dispute_id text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS dispute_prior_state jsonb;
