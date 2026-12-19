-- PixeoCommerce Stalls, Batch 2 Hardening (Sage B2 Security Review)
-- Needs: 20261220010000_stalls_money.sql
-- Apply to TEST DB (pixeocommerce-test) only until launch push.

-- 1. Move buyer access tokens off orders into a service-role-only hashed token table.
CREATE TABLE IF NOT EXISTS public.stall_order_tokens (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stall_order_tokens ENABLE ROW LEVEL SECURITY;

-- Explicitly no anon/authenticated policies: only service_role reads or writes tokens.
REVOKE ALL ON TABLE public.stall_order_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.stall_order_tokens TO service_role;

-- Backfill any existing plaintext buyer_access_token rows into sha256 hashes, then scrub orders.buyer_access_token.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'buyer_access_token'
  ) THEN
    INSERT INTO public.stall_order_tokens (order_id, token_hash)
    SELECT id, encode(extensions.digest(buyer_access_token, 'sha256'), 'hex')
    FROM public.orders
    WHERE buyer_access_token IS NOT NULL AND length(buyer_access_token) >= 10
    ON CONFLICT (order_id) DO NOTHING;

    UPDATE public.orders
    SET buyer_access_token = NULL
    WHERE buyer_access_token IS NOT NULL;
  END IF;
END $$;

REVOKE SELECT (buyer_access_token) ON public.orders FROM anon, authenticated;
REVOKE UPDATE (buyer_access_token) ON public.orders FROM anon, authenticated;

-- 2. Store-level payouts_frozen (matches B4a) + protect stall_shipping_config from direct owner writes.
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS payouts_frozen boolean NOT NULL DEFAULT false;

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
    NEW.payouts_frozen := false;
    NEW.stall_shipping_config := '{}'::jsonb;
    RETURN NEW;
  END IF;

  IF NEW.stripe_charges_enabled IS DISTINCT FROM OLD.stripe_charges_enabled
     OR NEW.stripe_payouts_enabled IS DISTINCT FROM OLD.stripe_payouts_enabled
     OR NEW.stripe_details_submitted IS DISTINCT FROM OLD.stripe_details_submitted
     OR NEW.trader_verified_at IS DISTINCT FROM OLD.trader_verified_at
     OR NEW.payouts_frozen IS DISTINCT FROM OLD.payouts_frozen
     OR NEW.stall_shipping_config IS DISTINCT FROM OLD.stall_shipping_config THEN
    RAISE EXCEPTION 'Cannot modify protected store payment, shipping, or verification column';
  END IF;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_stall_money_columns() FROM PUBLIC, anon, authenticated;

-- 3. Allow 'releasing' and 'cancelled' in orders.payout_status for atomic payout claims and expired pending orders.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payout_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payout_status_check
  CHECK (
    payout_status IS NULL
    OR payout_status IN ('pending', 'held', 'releasing', 'released', 'frozen', 'refunded', 'disputed', 'cancelled')
  );

-- 4. Validate products.digital_file_path on write: must be strictly '<store_id>/<safe-path>' with no '..' or leading '/'.
CREATE OR REPLACE FUNCTION public.validate_product_digital_file_path() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  p text;
BEGIN
  IF NEW.digital_file_path IS NULL OR btrim(NEW.digital_file_path) = '' THEN
    RETURN NEW;
  END IF;

  p := btrim(NEW.digital_file_path);

  IF p LIKE '/%' OR p LIKE '%..%' OR p LIKE '%\%' THEN
    RAISE EXCEPTION 'Invalid digital_file_path: path traversal or leading slash is not allowed';
  END IF;

  IF NEW.store_id IS NULL OR p NOT LIKE (NEW.store_id::text || '/%') THEN
    RAISE EXCEPTION 'Invalid digital_file_path: must be prefixed with store_id/';
  END IF;

  NEW.digital_file_path := p;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.validate_product_digital_file_path() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validate_product_digital_file_path ON public.products;
CREATE TRIGGER validate_product_digital_file_path
  BEFORE INSERT OR UPDATE OF digital_file_path, store_id ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.validate_product_digital_file_path();

-- 5. Atomic stock decrement RPC (prevents oversell under concurrent webhooks).
CREATE OR REPLACE FUNCTION public.decrement_product_stock_atomic(
  p_product_id uuid,
  p_qty integer
) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RETURN false;
  END IF;

  UPDATE public.products
  SET stock = stock - p_qty
  WHERE id = p_product_id
    AND stock IS NOT NULL
    AND stock >= p_qty;

  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.decrement_product_stock_atomic(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_product_stock_atomic(uuid, integer) TO service_role;

-- 6. DB-backed rate limiting for stall checkout & buyer order token endpoints.
CREATE TABLE IF NOT EXISTS public.stall_rate_limits (
  bucket_key text NOT NULL,
  window_start timestamptz NOT NULL,
  hit_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket_key, window_start)
);

ALTER TABLE public.stall_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.stall_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.stall_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_stall_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_epoch bigint;
  v_win timestamptz;
  v_hits integer;
BEGIN
  IF p_key IS NULL OR p_limit <= 0 OR p_window_seconds <= 0 THEN
    RETURN false;
  END IF;

  v_epoch := floor(extract(epoch FROM now()) / p_window_seconds)::bigint * p_window_seconds;
  v_win := to_timestamp(v_epoch);

  INSERT INTO public.stall_rate_limits (bucket_key, window_start, hit_count)
  VALUES (p_key, v_win, 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET hit_count = public.stall_rate_limits.hit_count + 1
  RETURNING hit_count INTO v_hits;

  -- Opportunistic cleanup of expired windows (> 2 hours old)
  DELETE FROM public.stall_rate_limits
  WHERE window_start < now() - interval '2 hours';

  RETURN v_hits <= p_limit;
END $$;

REVOKE ALL ON FUNCTION public.check_stall_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_stall_rate_limit(text, integer, integer) TO service_role;
