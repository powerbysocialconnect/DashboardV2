-- Migration: 20261207_store_plan_single_source.sql
-- Purpose: Make stores.current_plan_name the single source of truth for store plans.
--          1) normalize_entitlement_plan handles "Premuim" typo.
--          2) get_store_entitlements reads stores.current_plan_name only (no silent starter-store default).
--          3) get_effective_access_plan reads the user's store plan first, falling back to active subscription/one-time purchase if no store.
--          4) Deprecate plan columns on store_billing_settings.

CREATE OR REPLACE FUNCTION public.normalize_entitlement_plan(p_plan text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
  SELECT CASE cleaned
    WHEN 'launch' THEN 'launch-store'
    WHEN 'launch-store-free-plan' THEN 'launch-store'
    WHEN 'starter' THEN 'starter-store'
    WHEN 'entry-online-store' THEN 'starter-store'
    WHEN 'growth' THEN 'growth-store'
    WHEN 'growth-website' THEN 'growth-site'
    WHEN 'entry-website' THEN 'basic-site'
    WHEN 'premium' THEN 'premium-store'
    WHEN 'maintain' THEN 'maintain-store'
    WHEN 'maintenance' THEN 'maintain-store'
    WHEN 'maintenance-store' THEN 'maintain-store'
    WHEN 'maintain-store-maintenance-plan' THEN 'maintain-store'
    WHEN 'pro' THEN 'pro-store'
    WHEN 'custom' THEN 'custom-store'
    WHEN 'starter-free-trial' THEN 'starter-site'
    WHEN 'starter-site-free-plan' THEN 'starter-site'
    WHEN 'maintenance-site' THEN 'maintain-site'
    WHEN 'maintain-site-maintenance-plan' THEN 'maintain-site'
    ELSE NULLIF(cleaned, '')
  END
  FROM (
    SELECT trim(
      both '-' from regexp_replace(
        replace(lower(coalesce(p_plan, '')), 'premuim', 'premium'),
        '[^a-z0-9]+',
        '-',
        'g'
      )
    ) AS cleaned
  ) AS normalized;
$function$;

CREATE OR REPLACE FUNCTION public.get_store_entitlements(p_store_id uuid)
RETURNS TABLE(store_id uuid, plan_slug text, max_products integer, current_products integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_exists boolean;
  v_plan_raw text;
  v_slug text;
  v_max integer;
  v_count integer;
BEGIN
  SELECT true, s.current_plan_name
  INTO v_exists, v_plan_raw
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF NOT FOUND OR NOT v_exists THEN
    RAISE EXCEPTION 'Store not found: %', p_store_id;
  END IF;

  v_slug := public.normalize_entitlement_plan(v_plan_raw);

  IF v_slug IS NOT NULL THEN
    SELECT p.slug, p.max_products
    INTO v_slug, v_max
    FROM public.plans p
    WHERE p.slug = v_slug;
  END IF;

  IF NOT FOUND OR v_slug IS NULL THEN
    v_slug := NULL;
    v_max := 0;
  END IF;

  SELECT COUNT(*)::integer INTO v_count FROM public.products pr WHERE pr.store_id = p_store_id;
  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$function$;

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
      WHERE s.owner_id = p_user_id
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

COMMENT ON COLUMN public.store_billing_settings.plan_name IS
  'DEPRECATED: read stores.current_plan_name instead. Kept only for billing status and trial dates.';
COMMENT ON COLUMN public.store_billing_settings.subscription_plan IS
  'DEPRECATED: read stores.current_plan_name instead. Kept only for billing status and trial dates.';

-- T7: Starter Site runs as a normal store (unlimited products, 5 pages, Stripe Connect enabled)
UPDATE public.plans
SET track = 'store',
    max_products = NULL,
    max_pages = 5,
    stripe_connect_allowed = true
WHERE slug = 'starter-site';
