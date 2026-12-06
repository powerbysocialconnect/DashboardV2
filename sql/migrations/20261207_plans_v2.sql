-- Migration: 20261207_plans_v2.sql
-- Purpose: Sync public.plans rows (growth-store, growth-site, launch-store=NULL, premium-store=NULL, basic-site=3 pages)
--          and ensure normalize_entitlement_plan maps v2 display names cleanly.

INSERT INTO public.plans (
  slug,
  track,
  display_name,
  max_products,
  max_pages,
  max_storage_mb,
  custom_domain_allowed,
  stripe_connect_allowed,
  grace_period_days
)
VALUES
  ('launch-store',  'store', 'Launch Store',       NULL, 5,    1024,   false, true,  90),
  ('starter-store', 'store', 'Entry Online Store', 50,   5,    1024,   true,  true,  90),
  ('growth-store',  'store', 'Growth Store',       NULL, NULL, 2048,   true,  true,  90),
  ('premium-store', 'store', 'Premium Store',      NULL, NULL, 10240,  true,  true,  90),
  ('pro-store',     'store', 'Pro Store',          NULL, NULL, 51200,  true,  true,  90),
  ('custom-store',  'store', 'Custom Store',       NULL, NULL, 102400, true,  true,  90),
  ('starter-site',  'site',  'Starter Site',       0,    1,    1024,   false, false, 90),
  ('basic-site',    'site',  'Entry Website',      0,    3,    1024,   true,  false, 90),
  ('growth-site',   'site',  'Growth Website',     0,    NULL, 2048,   true,  false, 90),
  ('custom-site',   'site',  'Custom Site',        0,    NULL, 102400, true,  false, 90)
ON CONFLICT (slug) DO UPDATE SET
  track = EXCLUDED.track,
  display_name = EXCLUDED.display_name,
  max_products = EXCLUDED.max_products,
  max_pages = EXCLUDED.max_pages,
  max_storage_mb = EXCLUDED.max_storage_mb,
  custom_domain_allowed = EXCLUDED.custom_domain_allowed,
  stripe_connect_allowed = EXCLUDED.stripe_connect_allowed,
  grace_period_days = EXCLUDED.grace_period_days;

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
    WHEN 'growth-website' THEN 'growth-site'
    WHEN 'entry-website' THEN 'basic-site'
    WHEN 'premium' THEN 'premium-store'
    WHEN 'maintain' THEN 'maintain-store'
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
  FROM (SELECT trim(both '-' from regexp_replace(lower(p_plan), '[^a-z0-9]+', '-', 'g')) AS cleaned) AS normalized;
$function$;
