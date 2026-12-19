-- PixeoCommerce Stalls — Batch 4a: Reports, Verified Reviews, Moderation, Admin Plan Gifts & Audit Log
-- Compatible with B3's 20261220100000_stalls_messages.sql (creates stall_reports if not yet present, then alters it).

-- 1. Stall reports (buyer & seller reports on stalls or items)
CREATE TABLE IF NOT EXISTS public.stall_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id uuid NULL REFERENCES public.products(id) ON DELETE SET NULL,
  thread_id uuid NULL,
  reporter_role text NOT NULL DEFAULT 'buyer' CHECK (reporter_role IN ('buyer', 'seller')),
  reporter_email text NULL,
  reason text NOT NULL CHECK (reason IN ('not_received', 'not_as_described', 'fake', 'scam', 'offensive', 'other')),
  details text NULL,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stall_reports
  ADD COLUMN IF NOT EXISTS order_id uuid NULL REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS order_number text NULL,
  ADD COLUMN IF NOT EXISTS photo_url text NULL,
  ADD COLUMN IF NOT EXISTS reporter_ip text NULL,
  ADD COLUMN IF NOT EXISTS admin_action text NULL,
  ADD COLUMN IF NOT EXISTS admin_note text NULL,
  ADD COLUMN IF NOT EXISTS resolved_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_stall_reports_store_created
  ON public.stall_reports (store_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stall_reports_status_created
  ON public.stall_reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stall_reports_ip_created
  ON public.stall_reports (reporter_ip, created_at DESC)
  WHERE reporter_ip IS NOT NULL;

ALTER TABLE public.stall_reports ENABLE ROW LEVEL SECURITY;

-- 2. Verified-buyer reviews: enforce at most one review per completed order
CREATE UNIQUE INDEX IF NOT EXISTS product_reviews_order_uidx
  ON public.product_reviews (order_id)
  WHERE order_id IS NOT NULL;

-- 3. Stores: Stall moderation, payout freeze, auto-flag, and gift note/warning columns
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS stall_closed_reason text NULL,
  ADD COLUMN IF NOT EXISTS stall_closed_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS stall_closed_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS stall_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payouts_frozen boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_flagged boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_flag_reason text NULL,
  ADD COLUMN IF NOT EXISTS auto_flagged_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS gift_expiry_warned_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS gift_note text NULL;

CREATE INDEX IF NOT EXISTS idx_stores_stall_gifted_until
  ON public.stores (gifted_until)
  WHERE lane = 'stall' AND plan_source = 'admin_gift' AND gifted_until IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_stores_stall_auto_flagged
  ON public.stores (auto_flagged)
  WHERE lane = 'stall' AND auto_flagged = true;

-- Extend protect_stores_stall_columns() so owners cannot clear moderation/freeze/gift columns
CREATE OR REPLACE FUNCTION public.protect_stores_stall_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.lane = 'stall' THEN
      NEW.current_plan_name := 'stall-basic';
    ELSIF lower(coalesce(NEW.current_plan_name, '')) LIKE 'stall-%' THEN
      NEW.current_plan_name := NULL;
    END IF;
    NEW.lane := NULL;
    NEW.plan_source := 'signup';
    NEW.gifted_until := NULL;
    NEW.gifted_by := NULL;
    NEW.gift_note := NULL;
    NEW.gift_expiry_warned_at := NULL;
    NEW.stall_closed_reason := NULL;
    NEW.stall_closed_at := NULL;
    NEW.stall_closed_by := NULL;
    NEW.stall_paused := false;
    NEW.payouts_frozen := false;
    NEW.auto_flagged := false;
    NEW.auto_flag_reason := NULL;
    NEW.auto_flagged_at := NULL;
    RETURN NEW;
  END IF;
  IF NEW.lane IS DISTINCT FROM OLD.lane THEN RAISE EXCEPTION 'Cannot modify protected store column: lane'; END IF;
  IF NEW.current_plan_name IS DISTINCT FROM OLD.current_plan_name
     AND (OLD.lane = 'stall' OR lower(coalesce(NEW.current_plan_name, '')) LIKE 'stall-%') THEN
    RAISE EXCEPTION 'Cannot modify protected store column: current_plan_name';
  END IF;
  IF NEW.plan_source IS DISTINCT FROM OLD.plan_source THEN RAISE EXCEPTION 'Cannot modify protected store column: plan_source'; END IF;
  IF NEW.gifted_until IS DISTINCT FROM OLD.gifted_until THEN RAISE EXCEPTION 'Cannot modify protected store column: gifted_until'; END IF;
  IF NEW.gifted_by IS DISTINCT FROM OLD.gifted_by AND NEW.gifted_by IS NOT NULL THEN RAISE EXCEPTION 'Cannot modify protected store column: gifted_by'; END IF;
  IF NEW.gift_note IS DISTINCT FROM OLD.gift_note THEN RAISE EXCEPTION 'Cannot modify protected store column: gift_note'; END IF;
  IF NEW.gift_expiry_warned_at IS DISTINCT FROM OLD.gift_expiry_warned_at THEN RAISE EXCEPTION 'Cannot modify protected store column: gift_expiry_warned_at'; END IF;
  IF NEW.stall_closed_reason IS DISTINCT FROM OLD.stall_closed_reason THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_closed_reason'; END IF;
  IF NEW.stall_closed_at IS DISTINCT FROM OLD.stall_closed_at THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_closed_at'; END IF;
  IF NEW.stall_closed_by IS DISTINCT FROM OLD.stall_closed_by AND NEW.stall_closed_by IS NOT NULL THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_closed_by'; END IF;
  IF NEW.stall_paused IS DISTINCT FROM OLD.stall_paused THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_paused'; END IF;
  IF NEW.payouts_frozen IS DISTINCT FROM OLD.payouts_frozen THEN RAISE EXCEPTION 'Cannot modify protected store column: payouts_frozen'; END IF;
  IF NEW.auto_flagged IS DISTINCT FROM OLD.auto_flagged THEN RAISE EXCEPTION 'Cannot modify protected store column: auto_flagged'; END IF;
  IF NEW.auto_flag_reason IS DISTINCT FROM OLD.auto_flag_reason THEN RAISE EXCEPTION 'Cannot modify protected store column: auto_flag_reason'; END IF;
  IF NEW.auto_flagged_at IS DISTINCT FROM OLD.auto_flagged_at THEN RAISE EXCEPTION 'Cannot modify protected store column: auto_flagged_at'; END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_columns() FROM PUBLIC, anon, authenticated;

-- 4. Admin audit log for Stall plan gifts & moderation actions
CREATE TABLE IF NOT EXISTS public.stall_admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  admin_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  old_plan text NULL,
  new_plan text NULL,
  gifted_until timestamptz NULL,
  note text NULL,
  reason text NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stall_admin_audit_store_created
  ON public.stall_admin_audit_log (store_id, created_at DESC);

ALTER TABLE public.stall_admin_audit_log ENABLE ROW LEVEL SECURITY;
