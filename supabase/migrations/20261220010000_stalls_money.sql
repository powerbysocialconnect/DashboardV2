-- PixeoCommerce Stalls, Batch 2: Money, Held Payouts, Shipping Caps, US Tax Nexus, Trader Verification & Digital Downloads.
-- Needs: 20261219180000_stalls_foundation.sql, 20261219190000_stalls_plans.sql, 20261219200000_stalls_limits_tidy.sql
-- Apply to TEST DB (pixeocommerce-test) only until launch push.

-- 1. Stores: Stripe Connect Express state, Stall shipping config, Trader business verification.
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS stripe_connect_type text,
  ADD COLUMN IF NOT EXISTS stripe_charges_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_payouts_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_details_submitted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stall_shipping_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS trader_business_name text,
  ADD COLUMN IF NOT EXISTS trader_business_address text,
  ADD COLUMN IF NOT EXISTS trader_registration_number text,
  ADD COLUMN IF NOT EXISTS trader_verified_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stores_stripe_connect_type_check') THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_stripe_connect_type_check
      CHECK (stripe_connect_type IS NULL OR stripe_connect_type IN ('standard', 'express'));
  END IF;
END $$;

-- Protect server-managed Stripe Connect & Trader verification flags from direct client writes.
CREATE OR REPLACE FUNCTION public.protect_stores_stall_money_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.role() = 'service_role'
     OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.stripe_charges_enabled := false;
    NEW.stripe_payouts_enabled := false;
    NEW.stripe_details_submitted := false;
    NEW.trader_verified_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.stripe_charges_enabled IS DISTINCT FROM OLD.stripe_charges_enabled
     OR NEW.stripe_payouts_enabled IS DISTINCT FROM OLD.stripe_payouts_enabled
     OR NEW.stripe_details_submitted IS DISTINCT FROM OLD.stripe_details_submitted
     OR NEW.trader_verified_at IS DISTINCT FROM OLD.trader_verified_at THEN
    RAISE EXCEPTION 'Cannot modify protected store payment or verification column';
  END IF;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_money_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_stores_stall_money_columns ON public.stores;
CREATE TRIGGER protect_stores_stall_money_columns
  BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.protect_stores_stall_money_columns();

-- 2. Products: private digital file metadata for Stall Pro digital downloads.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS digital_file_path text,
  ADD COLUMN IF NOT EXISTS digital_file_name text,
  ADD COLUMN IF NOT EXISTS digital_file_size bigint;

-- 3. Orders: Stall held payouts, Buyer Protection, tax, domestic shipping, EU 14-day withdrawal & digital downloads.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_stall_order boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS buyer_protection_fee_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_payout_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buyer_country text,
  ADD COLUMN IF NOT EXISTS buyer_state text,
  ADD COLUMN IF NOT EXISTS shipping_service_name text,
  ADD COLUMN IF NOT EXISTS shipping_speed text,
  ADD COLUMN IF NOT EXISTS shipping_tracked boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS payout_status text,
  ADD COLUMN IF NOT EXISTS release_at timestamptz,
  ADD COLUMN IF NOT EXISTS buyer_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS problem_reported_at timestamptz,
  ADD COLUMN IF NOT EXISTS problem_reason text,
  ADD COLUMN IF NOT EXISTS stripe_transfer_id text,
  ADD COLUMN IF NOT EXISTS stripe_transfer_reversal_id text,
  ADD COLUMN IF NOT EXISTS buyer_access_token text,
  ADD COLUMN IF NOT EXISTS digital_waiver_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS digital_download_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS withdrawal_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS withdrawal_reason text,
  ADD COLUMN IF NOT EXISTS withdrawal_status text,
  ADD COLUMN IF NOT EXISTS offer_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payout_status_check') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payout_status_check
      CHECK (payout_status IS NULL OR payout_status IN ('pending', 'held', 'released', 'frozen', 'refunded', 'disputed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_shipping_speed_check') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_shipping_speed_check
      CHECK (shipping_speed IS NULL OR shipping_speed IN ('Standard', 'Express'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_withdrawal_status_check') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_withdrawal_status_check
      CHECK (withdrawal_status IS NULL OR withdrawal_status IN ('requested', 'approved', 'returned', 'refunded', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_stall_payout_due
  ON public.orders (payout_status, release_at)
  WHERE is_stall_order = true AND payout_status = 'held';

CREATE INDEX IF NOT EXISTS idx_orders_stall_us_state
  ON public.orders (buyer_country, buyer_state)
  WHERE is_stall_order = true AND buyer_country = 'US';

-- 4. Admin-editable shipping price cap overrides (soft cap + hard cap in minor units).
CREATE TABLE IF NOT EXISTS public.stall_shipping_cap_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code text NOT NULL,
  carrier_name text NOT NULL,
  service_name text NOT NULL,
  soft_cap_minor integer NOT NULL CHECK (soft_cap_minor >= 0),
  hard_cap_minor integer NOT NULL CHECK (hard_cap_minor >= soft_cap_minor),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country_code, carrier_name, service_name)
);

ALTER TABLE public.stall_shipping_cap_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stall_shipping_cap_overrides_public_read ON public.stall_shipping_cap_overrides;
CREATE POLICY stall_shipping_cap_overrides_public_read
  ON public.stall_shipping_cap_overrides
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS stall_shipping_cap_overrides_admin_write ON public.stall_shipping_cap_overrides;
CREATE POLICY stall_shipping_cap_overrides_admin_write
  ON public.stall_shipping_cap_overrides
  FOR ALL
  USING (
    auth.role() = 'service_role'
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  )
  WITH CHECK (
    auth.role() = 'service_role'
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

-- 5. US state sales-tax threshold settings (admin toggles tax per state once threshold is reached).
CREATE TABLE IF NOT EXISTS public.stall_us_state_tax_settings (
  state_code text PRIMARY KEY CHECK (state_code ~ '^[A-Z]{2}$'),
  state_name text NOT NULL,
  threshold_cents bigint NOT NULL DEFAULT 10000000 CHECK (threshold_cents >= 0),
  threshold_orders integer NOT NULL DEFAULT 200 CHECK (threshold_orders >= 0),
  tax_enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stall_us_state_tax_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stall_us_state_tax_settings_admin_all ON public.stall_us_state_tax_settings;
CREATE POLICY stall_us_state_tax_settings_admin_all
  ON public.stall_us_state_tax_settings
  FOR ALL
  USING (
    auth.role() = 'service_role'
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  )
  WITH CHECK (
    auth.role() = 'service_role'
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );
