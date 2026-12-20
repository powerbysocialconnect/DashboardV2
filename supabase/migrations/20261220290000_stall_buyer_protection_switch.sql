-- PixeoCommerce Stalls: admin-only per-stall "Buyer Protection" switch (default ON).
-- Needs: 20261220280000_stall_unlimited_items.sql (protect_stores_stall_columns, latest body) and
--        20261220200000_stalls_b4a_moderation_reviews.sql (stall_admin_audit_log).
--
-- Additive and safe: three new defaulted/nullable columns on stores, and one CREATE OR REPLACE of
-- protect_stores_stall_columns() that keeps its signature, grants and trigger and only adds guards.
-- Every existing stall keeps Buyer Protection ON (column default true). Orders already placed keep the
-- fee stored in stall_orders.buyer_protection_fee_minor; this column only affects NEW carts.
-- NOT applied to live. Follow supabase-live-migration-safety (dry run in a rolled-back transaction,
-- owner and anon checks) and get founder approval first.
--
-- Rollback: UPDATE public.stores SET buyer_protection_enabled = true; re-run the previous
-- protect_stores_stall_columns() (20261220280000), then optionally DROP the three columns.

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS buyer_protection_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS buyer_protection_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS buyer_protection_at timestamptz NULL;

COMMENT ON COLUMN public.stores.buyer_protection_enabled IS 'Admin switch: when false, no Buyer Protection fee is added for this stall''s new orders. Only an admin or the service role can change it.';
COMMENT ON COLUMN public.stores.buyer_protection_by IS 'The admin who last changed buyer_protection_enabled.';
COMMENT ON COLUMN public.stores.buyer_protection_at IS 'When buyer_protection_enabled was last changed.';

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
    ELSIF lower(trim(coalesce(NEW.current_plan_name, ''))) LIKE 'stall%' THEN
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
    NEW.unlimited_items := false;
    NEW.unlimited_items_by := NULL;
    NEW.unlimited_items_at := NULL;
    NEW.buyer_protection_enabled := true;
    NEW.buyer_protection_by := NULL;
    NEW.buyer_protection_at := NULL;
    RETURN NEW;
  END IF;
  IF NEW.lane IS DISTINCT FROM OLD.lane THEN RAISE EXCEPTION 'Cannot modify protected store column: lane'; END IF;
  IF NEW.current_plan_name IS DISTINCT FROM OLD.current_plan_name
     AND (
       OLD.lane = 'stall'
       OR lower(trim(coalesce(OLD.current_plan_name, ''))) LIKE 'stall%'
       OR lower(trim(coalesce(NEW.current_plan_name, ''))) LIKE 'stall%'
     ) THEN
    RAISE EXCEPTION 'Cannot modify protected store column: current_plan_name';
  END IF;
  IF NEW.plan_source IS DISTINCT FROM OLD.plan_source THEN RAISE EXCEPTION 'Cannot modify protected store column: plan_source'; END IF;
  IF NEW.gifted_until IS DISTINCT FROM OLD.gifted_until THEN RAISE EXCEPTION 'Cannot modify protected store column: gifted_until'; END IF;
  -- The foreign key may clear gifted_by when the admin's profile is removed.
  IF NEW.gifted_by IS DISTINCT FROM OLD.gifted_by AND NEW.gifted_by IS NOT NULL THEN RAISE EXCEPTION 'Cannot modify protected store column: gifted_by'; END IF;
  IF NEW.gift_note IS DISTINCT FROM OLD.gift_note THEN RAISE EXCEPTION 'Cannot modify protected store column: gift_note'; END IF;
  IF NEW.gift_expiry_warned_at IS DISTINCT FROM OLD.gift_expiry_warned_at THEN RAISE EXCEPTION 'Cannot modify protected store column: gift_expiry_warned_at'; END IF;
  IF NEW.stall_closed_reason IS DISTINCT FROM OLD.stall_closed_reason THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_closed_reason'; END IF;
  IF NEW.stall_closed_at IS DISTINCT FROM OLD.stall_closed_at THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_closed_at'; END IF;
  IF NEW.stall_closed_by IS DISTINCT FROM OLD.stall_closed_by THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_closed_by'; END IF;
  IF NEW.stall_paused IS DISTINCT FROM OLD.stall_paused THEN RAISE EXCEPTION 'Cannot modify protected store column: stall_paused'; END IF;
  IF NEW.payouts_frozen IS DISTINCT FROM OLD.payouts_frozen THEN RAISE EXCEPTION 'Cannot modify protected store column: payouts_frozen'; END IF;
  IF NEW.auto_flagged IS DISTINCT FROM OLD.auto_flagged THEN RAISE EXCEPTION 'Cannot modify protected store column: auto_flagged'; END IF;
  IF NEW.auto_flag_reason IS DISTINCT FROM OLD.auto_flag_reason THEN RAISE EXCEPTION 'Cannot modify protected store column: auto_flag_reason'; END IF;
  IF NEW.auto_flagged_at IS DISTINCT FROM OLD.auto_flagged_at THEN RAISE EXCEPTION 'Cannot modify protected store column: auto_flagged_at'; END IF;
  IF NEW.unlimited_items IS DISTINCT FROM OLD.unlimited_items THEN RAISE EXCEPTION 'Cannot modify protected store column: unlimited_items'; END IF;
  -- The foreign key may clear unlimited_items_by when the admin's profile is removed.
  IF NEW.unlimited_items_by IS DISTINCT FROM OLD.unlimited_items_by AND NEW.unlimited_items_by IS NOT NULL THEN RAISE EXCEPTION 'Cannot modify protected store column: unlimited_items_by'; END IF;
  IF NEW.unlimited_items_at IS DISTINCT FROM OLD.unlimited_items_at THEN RAISE EXCEPTION 'Cannot modify protected store column: unlimited_items_at'; END IF;
  IF NEW.buyer_protection_enabled IS DISTINCT FROM OLD.buyer_protection_enabled THEN RAISE EXCEPTION 'Cannot modify protected store column: buyer_protection_enabled'; END IF;
  -- The foreign key may clear buyer_protection_by when the admin's profile is removed.
  IF NEW.buyer_protection_by IS DISTINCT FROM OLD.buyer_protection_by AND NEW.buyer_protection_by IS NOT NULL THEN RAISE EXCEPTION 'Cannot modify protected store column: buyer_protection_by'; END IF;
  IF NEW.buyer_protection_at IS DISTINCT FROM OLD.buyer_protection_at THEN RAISE EXCEPTION 'Cannot modify protected store column: buyer_protection_at'; END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_columns() FROM PUBLIC, anon, authenticated;
