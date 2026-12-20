-- Domain orders now serve stalls, stores and websites. The lane decides the wording owners and admins see.
-- Additive: existing rows are stalls. The table keeps its name (stall_domain_orders).
ALTER TABLE public.stall_domain_orders
  ADD COLUMN IF NOT EXISTS lane text NOT NULL DEFAULT 'stall';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'stall_domain_orders_lane_check'
  ) THEN
    ALTER TABLE public.stall_domain_orders
      ADD CONSTRAINT stall_domain_orders_lane_check CHECK (lane IN ('stall', 'store', 'website'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS stall_domain_orders_lane_idx ON public.stall_domain_orders (lane, status);
