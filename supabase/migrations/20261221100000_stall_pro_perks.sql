-- PixeoCommerce Stalls — Pro Perks (Discount Codes + Stall-Wide Timed Sales)
-- Local/TEST migration only; never applied to live without founder approval.

-- 1. Stall-native discount codes (Pro only, enforced in RLS + API routes)
CREATE TABLE IF NOT EXISTS public.stall_discounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  code text NOT NULL,
  description text,
  type text NOT NULL CHECK (type IN ('percentage', 'fixed')),
  value numeric(10, 2) NOT NULL CHECK (value > 0),
  min_order_amount numeric(10, 2) DEFAULT 0 CHECK (min_order_amount IS NULL OR min_order_amount >= 0),
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  uses_count integer NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stall_discounts_code_format CHECK (
    char_length(code) BETWEEN 2 AND 40 AND code = upper(trim(code))
  ),
  CONSTRAINT stall_discounts_pct_range CHECK (
    type <> 'percentage' OR (value > 0 AND value <= 100)
  ),
  CONSTRAINT stall_discounts_dates_valid CHECK (
    starts_at IS NULL OR expires_at IS NULL OR expires_at > starts_at
  ),
  CONSTRAINT stall_discounts_store_code_unique UNIQUE (store_id, code)
);

CREATE INDEX IF NOT EXISTS idx_stall_discounts_store_active
  ON public.stall_discounts (store_id, is_active);

ALTER TABLE public.stall_discounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Stall owners read own stall discounts" ON public.stall_discounts;
CREATE POLICY "Stall owners read own stall discounts"
  ON public.stall_discounts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_discounts.store_id
        AND s.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Pro stall owners insert stall discounts" ON public.stall_discounts;
CREATE POLICY "Pro stall owners insert stall discounts"
  ON public.stall_discounts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_discounts.store_id
        AND s.owner_id = auth.uid()
        AND lower(coalesce(s.current_plan_name, '')) IN ('stall-pro', 'stall pro')
    )
  );

DROP POLICY IF EXISTS "Pro stall owners update stall discounts" ON public.stall_discounts;
CREATE POLICY "Pro stall owners update stall discounts"
  ON public.stall_discounts
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_discounts.store_id
        AND s.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_discounts.store_id
        AND s.owner_id = auth.uid()
        AND lower(coalesce(s.current_plan_name, '')) IN ('stall-pro', 'stall pro')
    )
  );

DROP POLICY IF EXISTS "Stall owners delete own stall discounts" ON public.stall_discounts;
CREATE POLICY "Stall owners delete own stall discounts"
  ON public.stall_discounts
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_discounts.store_id
        AND s.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.stall_discounts TO authenticated;
GRANT ALL ON TABLE public.stall_discounts TO service_role;

-- 2. Discount redemptions & checkout slot reservations (prevents oversubscription without burning abandoned checkouts)
CREATE TABLE IF NOT EXISTS public.stall_discount_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discount_id uuid NOT NULL REFERENCES public.stall_discounts(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  code text NOT NULL,
  discount_minor integer NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'redeemed', 'released')),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  redeemed_at timestamptz,
  released_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_stall_discount_redemptions_active
  ON public.stall_discount_redemptions (discount_id, status, expires_at);

ALTER TABLE public.stall_discount_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Stall owners read own discount redemptions" ON public.stall_discount_redemptions;
CREATE POLICY "Stall owners read own discount redemptions"
  ON public.stall_discount_redemptions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_discount_redemptions.store_id
        AND s.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

GRANT SELECT ON TABLE public.stall_discount_redemptions TO authenticated;
GRANT ALL ON TABLE public.stall_discount_redemptions TO service_role;

-- 3. Stall-wide timed sales (Pro only, enforced in RLS + API routes)
CREATE TABLE IF NOT EXISTS public.stall_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Stall sale',
  percent_off numeric(5, 2) NOT NULL CHECK (percent_off > 0 AND percent_off <= 90),
  scope text NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'items', 'categories')),
  product_ids uuid[] NOT NULL DEFAULT '{}',
  category_ids uuid[] NOT NULL DEFAULT '{}',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stall_sales_dates_valid CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_stall_sales_store_active
  ON public.stall_sales (store_id, is_active, starts_at, ends_at);

ALTER TABLE public.stall_sales ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Stall owners read own stall sales" ON public.stall_sales;
CREATE POLICY "Stall owners read own stall sales"
  ON public.stall_sales
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_sales.store_id
        AND s.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Pro stall owners insert stall sales" ON public.stall_sales;
CREATE POLICY "Pro stall owners insert stall sales"
  ON public.stall_sales
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_sales.store_id
        AND s.owner_id = auth.uid()
        AND lower(coalesce(s.current_plan_name, '')) IN ('stall-pro', 'stall pro')
    )
  );

DROP POLICY IF EXISTS "Pro stall owners update stall sales" ON public.stall_sales;
CREATE POLICY "Pro stall owners update stall sales"
  ON public.stall_sales
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_sales.store_id
        AND s.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_sales.store_id
        AND s.owner_id = auth.uid()
        AND lower(coalesce(s.current_plan_name, '')) IN ('stall-pro', 'stall pro')
    )
  );

DROP POLICY IF EXISTS "Stall owners delete own stall sales" ON public.stall_sales;
CREATE POLICY "Stall owners delete own stall sales"
  ON public.stall_sales
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_sales.store_id
        AND s.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.stall_sales TO authenticated;
GRANT ALL ON TABLE public.stall_sales TO service_role;

-- 4. Link stall discounts & sales onto orders (additive)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS stall_discount_id uuid REFERENCES public.stall_discounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS discount_code text,
  ADD COLUMN IF NOT EXISTS discount_minor integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stall_sale_id uuid REFERENCES public.stall_sales(id) ON DELETE SET NULL;

-- 5. Tighten legacy public.discounts RLS so Basic/Plus stalls cannot bypass Pro gate via direct Supabase client
DROP POLICY IF EXISTS "Store owners can access their discounts" ON public.discounts;
DROP POLICY IF EXISTS "Store owners read or delete their discounts" ON public.discounts;
CREATE POLICY "Store owners read or delete their discounts"
  ON public.discounts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = discounts.store_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Store owners delete their discounts" ON public.discounts;
CREATE POLICY "Store owners delete their discounts"
  ON public.discounts
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = discounts.store_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Store owners insert their discounts" ON public.discounts;
CREATE POLICY "Store owners insert their discounts"
  ON public.discounts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = discounts.store_id
        AND s.owner_id = auth.uid()
        AND (
          (lower(coalesce(s.current_plan_name, '')) NOT LIKE 'stall%' AND coalesce(s.branding->>'kind', '') <> 'stall')
          OR lower(coalesce(s.current_plan_name, '')) IN ('stall-pro', 'stall pro')
        )
    )
  );

DROP POLICY IF EXISTS "Store owners update their discounts" ON public.discounts;
CREATE POLICY "Store owners update their discounts"
  ON public.discounts
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = discounts.store_id
        AND s.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = discounts.store_id
        AND s.owner_id = auth.uid()
        AND (
          (lower(coalesce(s.current_plan_name, '')) NOT LIKE 'stall%' AND coalesce(s.branding->>'kind', '') <> 'stall')
          OR lower(coalesce(s.current_plan_name, '')) IN ('stall-pro', 'stall pro')
        )
    )
  );

-- 6. Atomic discount reservation, webhook redemption, and expiry release RPCs (service_role only)
CREATE OR REPLACE FUNCTION public.reserve_stall_discount_slot(
  p_discount_id uuid,
  p_store_id uuid,
  p_order_id uuid,
  p_code text,
  p_discount_minor integer,
  p_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_discount public.stall_discounts%ROWTYPE;
  v_reserved integer;
BEGIN
  SELECT * INTO v_discount
  FROM public.stall_discounts
  WHERE id = p_discount_id
    AND store_id = p_store_id
    AND is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_discount.starts_at IS NOT NULL AND v_discount.starts_at > now() THEN
    RETURN false;
  END IF;

  IF v_discount.expires_at IS NOT NULL AND v_discount.expires_at <= now() THEN
    RETURN false;
  END IF;

  IF v_discount.max_uses IS NOT NULL THEN
    SELECT count(*) INTO v_reserved
    FROM public.stall_discount_redemptions
    WHERE discount_id = p_discount_id
      AND status = 'reserved'
      AND expires_at > now()
      AND order_id <> p_order_id;

    IF (v_discount.uses_count + v_reserved) >= v_discount.max_uses THEN
      RETURN false;
    END IF;
  END IF;

  INSERT INTO public.stall_discount_redemptions (
    discount_id, store_id, order_id, code, discount_minor, status, expires_at
  ) VALUES (
    p_discount_id, p_store_id, p_order_id, p_code, greatest(0, p_discount_minor), 'reserved', p_expires_at
  )
  ON CONFLICT (order_id) DO NOTHING;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_stall_discount_slot(
  p_order_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.stall_discount_redemptions%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.stall_discount_redemptions
  WHERE order_id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_row.status = 'redeemed' THEN
    RETURN true;
  END IF;

  UPDATE public.stall_discount_redemptions
  SET status = 'redeemed', redeemed_at = now()
  WHERE id = v_row.id;

  UPDATE public.stall_discounts
  SET uses_count = uses_count + 1, updated_at = now()
  WHERE id = v_row.discount_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_stall_discount_slot(
  p_order_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.stall_discount_redemptions
  SET status = 'released', released_at = now()
  WHERE order_id = p_order_id
    AND status = 'reserved';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_stall_discount_slot(uuid, uuid, uuid, text, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_stall_discount_slot(uuid, uuid, uuid, text, integer, timestamptz) TO service_role;

REVOKE ALL ON FUNCTION public.redeem_stall_discount_slot(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_stall_discount_slot(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.release_stall_discount_slot(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_stall_discount_slot(uuid) TO service_role;
