-- Phase 1 Unified Migration: Security, RLS Hardening, Canonical Plans, Quotas, Webhooks & Site Lifecycle
-- Run in Supabase SQL Editor (shared PixeoCommerce + Shopi project). Idempotent.

-- ============================================================================
-- 1. PROFILES RLS HARDENING (Prevent self-escalation of is_admin / billing)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can update own subscription data" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

CREATE POLICY "Users can update safe profile fields"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND is_admin IS NOT DISTINCT FROM (SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid())
    AND subscription_status IS NOT DISTINCT FROM (SELECT p.subscription_status FROM public.profiles p WHERE p.id = auth.uid())
    AND subscription_plan IS NOT DISTINCT FROM (SELECT p.subscription_plan FROM public.profiles p WHERE p.id = auth.uid())
    AND stripe_customer_id IS NOT DISTINCT FROM (SELECT p.stripe_customer_id FROM public.profiles p WHERE p.id = auth.uid())
    AND stripe_subscription_id IS NOT DISTINCT FROM (SELECT p.stripe_subscription_id FROM public.profiles p WHERE p.id = auth.uid())
    AND has_used_launch_store IS NOT DISTINCT FROM (SELECT p.has_used_launch_store FROM public.profiles p WHERE p.id = auth.uid())
    AND has_used_starter_site IS NOT DISTINCT FROM (SELECT p.has_used_starter_site FROM public.profiles p WHERE p.id = auth.uid())
  );

-- ============================================================================
-- 2. STORES LIFECYCLE, DOMAIN, STRIPE CONNECT & RLS
-- ============================================================================
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS custom_domain TEXT NULL,
  ADD COLUMN IF NOT EXISTS domain_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_account_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS is_disabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_status TEXT NOT NULL DEFAULT 'active'
    CHECK (public_status IN ('active', 'paused_full', 'paused_checkout', 'trashed')),
  ADD COLUMN IF NOT EXISTS billing_status TEXT NOT NULL DEFAULT 'active'
    CHECK (billing_status IN ('active', 'grace', 'past_due', 'suspended', 'canceled')),
  ADD COLUMN IF NOT EXISTS grace_ends_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS pause_reason TEXT NULL
    CHECK (pause_reason IS NULL OR pause_reason IN ('maintenance', 'merchant_request', 'payment_overdue', 'other')),
  ADD COLUMN IF NOT EXISTS pause_note_private TEXT NULL,
  ADD COLUMN IF NOT EXISTS public_notice_copy TEXT NULL,
  ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS paused_by UUID NULL,
  ADD COLUMN IF NOT EXISTS scheduled_resume_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS trashed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS trashed_by UUID NULL,
  ADD COLUMN IF NOT EXISTS purge_after TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS deleted_snapshot JSONB NULL;

CREATE UNIQUE INDEX IF NOT EXISTS stores_subdomain_unique_idx
  ON public.stores (LOWER(subdomain))
  WHERE subdomain IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS stores_custom_domain_unique_idx
  ON public.stores (LOWER(custom_domain))
  WHERE custom_domain IS NOT NULL;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active stores" ON public.stores;
CREATE POLICY "Public can view active stores"
  ON public.stores
  FOR SELECT
  USING (is_disabled = false AND public_status IN ('active', 'paused_checkout'));

DROP POLICY IF EXISTS "Owners can view own stores" ON public.stores;
CREATE POLICY "Owners can view own stores"
  ON public.stores
  FOR SELECT
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owners can insert own stores" ON public.stores;
CREATE POLICY "Owners can insert own stores"
  ON public.stores
  FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owners can update safe store fields" ON public.stores;
CREATE POLICY "Owners can update safe store fields"
  ON public.stores
  FOR UPDATE
  USING (auth.uid() = owner_id AND public_status <> 'trashed')
  WITH CHECK (
    auth.uid() = owner_id
    AND is_disabled IS NOT DISTINCT FROM (SELECT s.is_disabled FROM public.stores s WHERE s.id = stores.id)
    AND billing_status IS NOT DISTINCT FROM (SELECT s.billing_status FROM public.stores s WHERE s.id = stores.id)
    AND stripe_account_id IS NOT DISTINCT FROM (SELECT s.stripe_account_id FROM public.stores s WHERE s.id = stores.id)
    AND domain_verified IS NOT DISTINCT FROM (SELECT s.domain_verified FROM public.stores s WHERE s.id = stores.id)
  );

-- ============================================================================
-- 3. CANONICAL PLANS TABLE (25 / 50 / 100 / Unlimited) & QUOTA ENFORCEMENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.plans (
  slug TEXT PRIMARY KEY,
  track TEXT NOT NULL CHECK (track IN ('store', 'site', 'bundle')),
  display_name TEXT NOT NULL,
  stripe_price_id_monthly TEXT NULL,
  stripe_price_id_yearly TEXT NULL,
  stripe_price_id_onetime TEXT NULL,
  max_products INTEGER NULL, -- NULL = Unlimited
  max_pages INTEGER NULL,
  max_storage_mb INTEGER NULL,
  allowed_template_tiers TEXT[] NOT NULL DEFAULT ARRAY['starter'],
  custom_domain_allowed BOOLEAN NOT NULL DEFAULT false,
  stripe_connect_allowed BOOLEAN NOT NULL DEFAULT false,
  grace_period_days INTEGER NOT NULL DEFAULT 90,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.plans (slug, track, display_name, max_products, custom_domain_allowed, stripe_connect_allowed, grace_period_days)
VALUES
  ('launch-store',   'store',  'Launch Store',       25,   false, true,  90),
  ('starter-store',  'store',  'Starter Store',      50,   true,  true,  90),
  ('premium-store',  'store',  'Premium Store',      100,  true,  true,  90),
  ('maintain-store', 'store',  'Maintenance Store',  NULL, true,  true,  90),
  ('pro-store',      'store',  'Pro Store',          NULL, true,  true,  90),
  ('custom-store',   'store',  'Custom Store',       NULL, true,  true,  90),
  ('starter-site',   'site',   'Starter Site',       0,    false, false, 90),
  ('maintain-site',  'site',   'Maintenance Site',   0,    true,  false, 90),
  ('pro-site',       'site',   'Pro Site',           0,    true,  false, 90),
  ('custom-site',    'site',   'Custom Site',        0,    true,  false, 90)
ON CONFLICT (slug) DO UPDATE SET
  max_products = EXCLUDED.max_products,
  custom_domain_allowed = EXCLUDED.custom_domain_allowed,
  stripe_connect_allowed = EXCLUDED.stripe_connect_allowed,
  grace_period_days = EXCLUDED.grace_period_days;

CREATE OR REPLACE FUNCTION public.get_store_entitlements(p_store_id UUID)
RETURNS TABLE (
  store_id UUID,
  plan_slug TEXT,
  max_products INTEGER,
  current_products INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_owner_id UUID;
  v_plan_raw TEXT;
  v_slug TEXT;
  v_max INTEGER;
  v_count INTEGER;
BEGIN
  SELECT s.owner_id INTO v_owner_id FROM public.stores s WHERE s.id = p_store_id;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Store not found: %', p_store_id;
  END IF;

  SELECT p.subscription_plan INTO v_plan_raw FROM public.profiles p WHERE p.id = v_owner_id;
  v_slug := COALESCE(LOWER(v_plan_raw), 'starter-store');

  IF v_slug LIKE '%launch%' THEN v_slug := 'launch-store';
  ELSIF v_slug LIKE '%premium%' THEN v_slug := 'premium-store';
  ELSIF v_slug LIKE '%maintain%' THEN v_slug := 'maintain-store';
  ELSIF v_slug LIKE '%pro%' THEN v_slug := 'pro-store';
  ELSIF v_slug LIKE '%custom%' THEN v_slug := 'custom-store';
  ELSE v_slug := 'starter-store';
  END IF;

  SELECT pl.max_products INTO v_max FROM public.plans pl WHERE pl.slug = v_slug;
  SELECT COUNT(*)::INTEGER INTO v_count FROM public.products pr WHERE pr.store_id = p_store_id;

  RETURN QUERY SELECT p_store_id, v_slug, v_max, v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_store_product_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_ent RECORD;
BEGIN
  PERFORM 1 FROM public.stores s WHERE s.id = NEW.store_id FOR UPDATE;
  SELECT * INTO v_ent FROM public.get_store_entitlements(NEW.store_id);

  IF v_ent.max_products IS NOT NULL AND v_ent.current_products >= v_ent.max_products THEN
    RAISE EXCEPTION 'QUOTA_EXCEEDED:products: limit % reached for plan %', v_ent.max_products, v_ent.plan_slug
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_store_product_quota ON public.products;
CREATE TRIGGER trg_enforce_store_product_quota
  BEFORE INSERT ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_store_product_quota();

-- ============================================================================
-- 4. STRIPE WEBHOOK IDEMPOTENCY, ORDERS, DISCOUNTS & ATOMIC STOCK
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  account_id TEXT NULL,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS discounts_store_code_unique_idx
  ON public.discounts (store_id, LOWER(code));

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS store_snapshot JSONB NULL,
  ADD COLUMN IF NOT EXISTS site_deleted_at TIMESTAMPTZ NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_stripe_session_id_unique_idx
  ON public.orders (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.decrement_product_stock(p_product_id UUID, p_quantity INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public.products
  SET stock = stock - p_quantity
  WHERE id = p_product_id AND stock >= p_quantity;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

-- ============================================================================
-- 5. ADMIN AUDIT LOGS, SITE PURGE JOBS & GRACE EXPIRY RPC
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL,
  site_id UUID NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failed', 'partial')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_purge_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL,
  subdomain TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NULL,
  steps_completed JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ NULL
);

DROP FUNCTION IF EXISTS public.disable_expired_grace_sites();
CREATE OR REPLACE FUNCTION public.disable_expired_grace_sites()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE public.stores
  SET billing_status = 'suspended',
      is_disabled = true
  WHERE billing_status = 'grace'
    AND grace_ends_at IS NOT NULL
    AND grace_ends_at <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
