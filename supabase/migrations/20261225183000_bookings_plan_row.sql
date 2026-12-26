-- =============================================================================
-- Add `website-bookings-blog` plan row to public.plans
-- Matches lib/billing/plans.ts (0 products, 50 GB storage, custom domain allowed).
-- The plan is hidden and cannot be bought, and it does not include bookings: those are
-- a paid add-on per website (20261225200000_bookings_addon.sql). Safe to run twice;
-- never overwrites an existing row.
-- =============================================================================

INSERT INTO public.plans (
  slug, track, display_name,
  stripe_price_id_monthly, stripe_price_id_yearly, stripe_price_id_onetime,
  max_products, max_pages, max_storage_mb,
  allowed_template_tiers, custom_domain_allowed, stripe_connect_allowed, grace_period_days
) VALUES (
  'website-bookings-blog',
  'site',
  'Website + Bookings + Blog',
  NULL,
  NULL,
  NULL,
  0,
  NULL,
  51200,
  ARRAY['starter'],
  true,
  false,
  90
)
ON CONFLICT (slug) DO NOTHING;
