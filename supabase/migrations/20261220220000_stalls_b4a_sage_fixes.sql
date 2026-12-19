-- PixeoCommerce Stalls — Batch 4a Sage Review Fixes
-- 1. Align protect_stores_stall_columns() with B1 tidy (20261219200000_stalls_limits_tidy.sql):
--    use lower(trim(coalesce(..., ''))) LIKE 'stall%' and allow FK clearing of gifted_by to NULL.
-- 2. Exclude stall stores from product_reviews owner UPDATE/DELETE policies + add a trigger
--    so non-admins cannot delete stall reviews or change anything other than setting owner_reply once.
-- 3. Add stall_report_uploads for DB-backed upload rate limiting and unattached-file cleanup.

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
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_columns() FROM PUBLIC, anon, authenticated;

-- Exclude stall stores from direct owner UPDATE/DELETE policies on product_reviews
DROP POLICY IF EXISTS product_reviews_owner_update ON public.product_reviews;
CREATE POLICY product_reviews_owner_update
  ON public.product_reviews
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = product_reviews.store_id
        AND s.owner_id = auth.uid()
        AND coalesce(s.lane, '') <> 'stall'
        AND lower(trim(coalesce(s.current_plan_name, ''))) NOT LIKE 'stall%'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = product_reviews.store_id
        AND s.owner_id = auth.uid()
        AND coalesce(s.lane, '') <> 'stall'
        AND lower(trim(coalesce(s.current_plan_name, ''))) NOT LIKE 'stall%'
    )
  );

DROP POLICY IF EXISTS product_reviews_owner_delete ON public.product_reviews;
CREATE POLICY product_reviews_owner_delete
  ON public.product_reviews
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = product_reviews.store_id
        AND s.owner_id = auth.uid()
        AND coalesce(s.lane, '') <> 'stall'
        AND lower(trim(coalesce(s.current_plan_name, ''))) NOT LIKE 'stall%'
    )
  );

-- Defense-in-depth trigger: for stall stores, non-admins / non-service-role cannot delete reviews
-- and cannot update any column except setting owner_reply once.
CREATE OR REPLACE FUNCTION public.protect_stall_product_reviews() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_is_stall boolean := false;
BEGIN
  IF auth.role() = 'service_role'
     OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  SELECT (coalesce(s.lane, '') = 'stall' OR lower(trim(coalesce(s.current_plan_name, ''))) LIKE 'stall%')
  INTO v_is_stall
  FROM public.stores s
  WHERE s.id = OLD.store_id;

  IF NOT coalesce(v_is_stall, false) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Stall reviews cannot be deleted by the seller';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.rating IS DISTINCT FROM OLD.rating
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.body IS DISTINCT FROM OLD.body
     OR NEW.author_name IS DISTINCT FROM OLD.author_name
     OR NEW.author_email IS DISTINCT FROM OLD.author_email
     OR NEW.verified IS DISTINCT FROM OLD.verified
     OR NEW.order_id IS DISTINCT FROM OLD.order_id THEN
    RAISE EXCEPTION 'Stall reviews cannot be edited by the seller';
  END IF;

  IF OLD.owner_reply IS NOT NULL AND NEW.owner_reply IS DISTINCT FROM OLD.owner_reply THEN
    RAISE EXCEPTION 'Stall review reply can only be added once';
  END IF;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stall_product_reviews() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_stall_product_reviews ON public.product_reviews;
CREATE TRIGGER trg_protect_stall_product_reviews
  BEFORE UPDATE OR DELETE ON public.product_reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_stall_product_reviews();

CREATE TABLE IF NOT EXISTS public.stall_report_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  ip_hash text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  attached_report_id uuid NULL REFERENCES public.stall_reports(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stall_report_uploads_ip_created
  ON public.stall_report_uploads (ip_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stall_report_uploads_unattached_created
  ON public.stall_report_uploads (created_at)
  WHERE attached_report_id IS NULL;

ALTER TABLE public.stall_report_uploads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.stall_report_uploads FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.stall_report_uploads TO service_role;
