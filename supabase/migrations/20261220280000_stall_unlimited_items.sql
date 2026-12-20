-- PixeoCommerce Stalls: admin "Unlimited items" override for one stall.
-- Needs: 20261220220000_stalls_b4a_sage_fixes.sql (protect_stores_stall_columns) and
--        sql/migrations/20261220_admin_override_in_store_entitlements.sql (get_store_entitlements).
--
-- Additive and safe: three new nullable-or-defaulted columns, and two CREATE OR REPLACE function
-- bodies that keep their signatures, grants and triggers. Nothing is dropped or rewritten.
-- NOT applied to live. Follow the supabase-live-migration-safety steps (dry run in a rolled-back
-- transaction, owner and anon checks) and get founder approval first.
--
-- 1. stores.unlimited_items (default false) lifts the item count cap for that one stall.
--    stores.unlimited_items_by / unlimited_items_at record which admin set it and when.
-- 2. get_store_entitlements returns max_products NULL (no cap) for such a stall. The products
--    insert trigger enforce_store_product_quota already treats NULL as "no cap", so every insert
--    path (API, import, dashboard) follows it. Every other rule stays exactly as before.
-- 3. protect_stores_stall_columns stops owners setting or clearing the three columns. Admins and
--    the service role still can (the same bypass the gift columns use).
--
-- Rollback: UPDATE public.stores SET unlimited_items = false; then re-run the previous
-- get_store_entitlements and protect_stores_stall_columns definitions (files named above), then
-- optionally DROP the three columns.

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS unlimited_items boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS unlimited_items_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS unlimited_items_at timestamptz NULL;

COMMENT ON COLUMN public.stores.unlimited_items IS 'Admin override: this one stall has no item count cap. Only an admin or the service role can change it.';
COMMENT ON COLUMN public.stores.unlimited_items_by IS 'The admin who last changed unlimited_items.';
COMMENT ON COLUMN public.stores.unlimited_items_at IS 'When unlimited_items was last changed.';

CREATE OR REPLACE FUNCTION public.get_store_entitlements(p_store_id uuid)
RETURNS TABLE(store_id uuid, plan_slug text, max_products integer, current_products integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_owner uuid;
  v_plan_raw text;
  v_unlimited boolean;
  v_slug text;
  v_max integer;
  v_count integer;
BEGIN
  SELECT s.owner_id, s.current_plan_name, s.unlimited_items
  INTO v_owner, v_plan_raw, v_unlimited
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store not found: %', p_store_id;
  END IF;

  SELECT p.slug, p.max_products
  INTO v_slug, v_max
  FROM public.get_active_admin_plan_override(v_owner) o
  JOIN public.plans p ON p.slug = public.normalize_entitlement_plan(o.plan_slug);

  IF v_slug IS NULL THEN
    SELECT p.slug, p.max_products
    INTO v_slug, v_max
    FROM public.plans p
    WHERE p.slug = public.normalize_entitlement_plan(v_plan_raw);
  END IF;

  IF v_slug IS NULL THEN
    v_max := 0;
  END IF;

  -- Admin override for this one stall: no item count cap.
  IF v_unlimited IS TRUE THEN
    v_max := NULL;
  END IF;

  SELECT COUNT(*)::integer INTO v_count FROM public.products pr WHERE pr.store_id = p_store_id;
  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$function$;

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
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_columns() FROM PUBLIC, anon, authenticated;
