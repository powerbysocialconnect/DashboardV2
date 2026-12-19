-- PixeoCommerce Stalls, Batch 1: plan rows and where a stall's plan came from.
-- Needs: 20261219180000_stalls_foundation.sql
--
-- 1. Stall plans in public.plans, so the product quota trigger knows the 10 / 40 / 75 item limits.
-- 2. stores.plan_source / gifted_until / gifted_by. Every plan check keeps reading
--    stores.current_plan_name; these columns only say who set it. Stripe webhooks must skip
--    stalls where plan_source = 'admin_gift'.
-- 3. Owners cannot change their lane, plan source or gift through the API.
-- 4. A free stall never counts as the owner's account plan (it would hide their paid Store plan).

-- The live and test databases already have products.sale_price (the app reads it), but the baseline
-- dump does not, and the plan-limit trigger below reads NEW.sale_price. A no-op where it exists;
-- it lets the whole chain run on a fresh database.
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sale_price numeric(12,2);

INSERT INTO public.plans (
  slug, track, display_name,
  stripe_price_id_monthly, stripe_price_id_yearly, stripe_price_id_onetime,
  max_products, max_pages, max_storage_mb,
  allowed_template_tiers, custom_domain_allowed, stripe_connect_allowed, grace_period_days
) VALUES
  ('stall-basic', 'store', 'Stall Basic', NULL, NULL, NULL, 10, NULL, NULL, ARRAY['starter'], false, true, 90),
  ('stall-plus',  'store', 'Stall Plus',  NULL, NULL, NULL, 40, NULL, NULL, ARRAY['starter'], true,  true, 90),
  ('stall-pro',   'store', 'Stall Pro',   NULL, NULL, NULL, 75, NULL, NULL, ARRAY['starter'], true,  true, 90)
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS plan_source text NOT NULL DEFAULT 'signup',
  ADD COLUMN IF NOT EXISTS gifted_until timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS gifted_by uuid DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stores_plan_source_check') THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_plan_source_check CHECK (plan_source IN ('signup', 'stripe', 'admin_gift'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stores_gifted_by_fkey') THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_gifted_by_fkey FOREIGN KEY (gifted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

COMMENT ON COLUMN public.stores.plan_source IS 'Who set current_plan_name: signup, stripe or admin_gift. Billing must never change an admin_gift plan.';
COMMENT ON COLUMN public.stores.gifted_until IS 'End of an admin gift. NULL means no end date.';
COMMENT ON COLUMN public.stores.gifted_by IS 'Admin who gave the plan.';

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
    NEW.lane := NULL; NEW.plan_source := 'signup'; NEW.gifted_until := NULL; NEW.gifted_by := NULL;
    RETURN NEW;
  END IF;
  IF NEW.lane IS DISTINCT FROM OLD.lane THEN RAISE EXCEPTION 'Cannot modify protected store column: lane'; END IF;
  IF NEW.current_plan_name IS DISTINCT FROM OLD.current_plan_name
     AND (OLD.lane = 'stall' OR lower(coalesce(NEW.current_plan_name, '')) LIKE 'stall-%') THEN
    RAISE EXCEPTION 'Cannot modify protected store column: current_plan_name';
  END IF;
  IF NEW.plan_source IS DISTINCT FROM OLD.plan_source THEN RAISE EXCEPTION 'Cannot modify protected store column: plan_source'; END IF;
  IF NEW.gifted_until IS DISTINCT FROM OLD.gifted_until THEN RAISE EXCEPTION 'Cannot modify protected store column: gifted_until'; END IF;
  -- The foreign key may clear gifted_by when the admin's profile is removed.
  IF NEW.gifted_by IS DISTINCT FROM OLD.gifted_by AND NEW.gifted_by IS NOT NULL THEN RAISE EXCEPTION 'Cannot modify protected store column: gifted_by'; END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_stores_stall_columns ON public.stores;
CREATE TRIGGER protect_stores_stall_columns BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.protect_stores_stall_columns();

CREATE OR REPLACE FUNCTION public.enforce_stall_product_limits() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_lane text;
  v_plan text;
  v_max_photos integer;
  v_max_pins integer;
  v_allow_digital boolean;
  v_allow_sale boolean;
  v_pinned_count integer;
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN
    RETURN NEW;
  END IF;

  SELECT s.lane, s.current_plan_name INTO v_lane, v_plan
  FROM public.stores s WHERE s.id = NEW.store_id;

  IF v_lane IS DISTINCT FROM 'stall' THEN
    RETURN NEW;
  END IF;

  IF lower(coalesce(v_plan, '')) LIKE '%pro%' THEN
    v_max_photos := 12; v_max_pins := 10; v_allow_digital := true; v_allow_sale := true;
  ELSIF lower(coalesce(v_plan, '')) LIKE '%plus%' THEN
    v_max_photos := 8; v_max_pins := 3; v_allow_digital := false; v_allow_sale := true;
  ELSE
    v_max_photos := 4; v_max_pins := 0; v_allow_digital := false; v_allow_sale := false;
  END IF;

  IF NEW.item_type = 'digital' AND NOT v_allow_digital THEN
    RAISE EXCEPTION 'STALL_PLAN_LIMIT:digital_requires_pro';
  END IF;

  IF coalesce(cardinality(NEW.image_urls), 0) > v_max_photos THEN
    RAISE EXCEPTION 'STALL_PLAN_LIMIT:photo_limit_exceeded';
  END IF;

  IF (NEW.compare_at_price IS NOT NULL OR NEW.sale_price IS NOT NULL) AND NOT v_allow_sale THEN
    RAISE EXCEPTION 'STALL_PLAN_LIMIT:sale_price_requires_plus';
  END IF;

  IF NEW.pinned = true THEN
    IF v_max_pins = 0 THEN
      RAISE EXCEPTION 'STALL_PLAN_LIMIT:pin_requires_plus';
    END IF;
    SELECT count(*) INTO v_pinned_count
    FROM public.products
    WHERE store_id = NEW.store_id
      AND pinned = true
      AND (TG_OP = 'INSERT' OR id IS DISTINCT FROM NEW.id);
    IF v_pinned_count >= v_max_pins THEN
      RAISE EXCEPTION 'STALL_PLAN_LIMIT:pin_limit_exceeded';
    END IF;
  END IF;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.enforce_stall_product_limits() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_stall_product_limits ON public.products;
CREATE TRIGGER enforce_stall_product_limits BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_stall_product_limits();

CREATE OR REPLACE FUNCTION public.get_effective_access_plan(p_user_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(
    (SELECT plan_slug FROM public.get_active_admin_plan_override(p_user_id)),
    (
      SELECT pl.slug
      FROM public.stores s
      JOIN public.plans pl ON pl.slug = public.normalize_entitlement_plan(s.current_plan_name)
      WHERE s.owner_id = p_user_id AND s.lane IS DISTINCT FROM 'stall'
      ORDER BY s.created_at DESC
      LIMIT 1
    ),
    (
      SELECT CASE
        WHEN normalized.plan NOT IN ('launch-store', 'starter-site')
             AND p.stripe_subscription_id IS NOT NULL
             AND p.subscription_status IN ('active', 'trialing')
             AND p.subscription_current_period_end > now()
          THEN normalized.plan
        WHEN normalized.plan = 'starter-site' AND purchase.site_valid THEN 'starter-site'
        WHEN purchase.store_valid THEN 'launch-store'
        WHEN purchase.site_valid THEN 'starter-site'
      END
      FROM public.profiles p
      CROSS JOIN LATERAL (SELECT public.normalize_entitlement_plan(p.subscription_plan) AS plan) AS normalized
      CROSS JOIN LATERAL (
        SELECT
          p.has_used_launch_store AND p.launch_store_payment_date + interval '2160 hours' > now() AS store_valid,
          p.has_used_starter_site AND p.starter_site_payment_date + interval '2160 hours' > now() AS site_valid
      ) AS purchase
      WHERE p.id = p_user_id
    )
  );
$function$;

