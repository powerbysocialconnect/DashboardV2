-- PixeoCommerce Stalls, Batch 4b: theme shop and Plus/Pro billing.
-- Needs: 20261219190000_stalls_plans.sql (plan_source, gifted_until).
--
-- 1. stall_theme_purchases: one row per stall and theme, kept forever (a purchase survives upgrade and downgrade).
-- 2. stall_subscriptions: the Plus or Pro subscription of a stall, written only by the Stripe webhook.
-- 3. stall_theme_catalog: optional admin overrides of a theme's price level and plan inclusion.
-- All three tables have RLS on and no policies: only the service role (our server) reads or writes them.

CREATE TABLE IF NOT EXISTS public.stall_theme_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  theme_code text NOT NULL,
  currency text NOT NULL CHECK (currency IN ('GBP', 'USD', 'EUR')),
  amount_minor integer NOT NULL CHECK (amount_minor >= 0),
  stripe_session_id text NOT NULL,
  stripe_payment_intent_id text,
  bought_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stall_theme_purchases_store_theme_key UNIQUE (store_id, theme_code),
  CONSTRAINT stall_theme_purchases_session_key UNIQUE (stripe_session_id)
);
ALTER TABLE public.stall_theme_purchases ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.stall_subscriptions (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  stripe_customer_id text,
  stripe_subscription_id text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('plus', 'pro')),
  currency text NOT NULL CHECK (currency IN ('GBP', 'USD', 'EUR')),
  status text NOT NULL,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  current_period_end timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stall_subscriptions_subscription_key UNIQUE (stripe_subscription_id)
);
ALTER TABLE public.stall_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.stall_theme_catalog (
  theme_code text PRIMARY KEY,
  price_tier text CHECK (price_tier IN ('199', '299', '499')),
  included_in_plus boolean NOT NULL DEFAULT false,
  pro_only boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- A Pro-only theme is never sold one-off.
  CONSTRAINT stall_theme_catalog_pro_only_not_for_sale CHECK (NOT pro_only OR price_tier IS NULL)
);
ALTER TABLE public.stall_theme_catalog ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.stall_theme_purchases IS 'One-off stall theme purchases. Written by the Stripe webhook only; kept forever.';
COMMENT ON TABLE public.stall_subscriptions IS 'Stall Plus/Pro subscription state. Written by the Stripe webhook only. Gifted stalls (plan_source = admin_gift) are never changed by it.';
