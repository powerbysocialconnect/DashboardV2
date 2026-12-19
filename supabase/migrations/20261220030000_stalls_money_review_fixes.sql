-- PixeoCommerce Stalls, Batch 2 Review Fixes (Sage Re-Review)
-- Needs: 20261220020000_stalls_money_hardening.sql
-- Apply to TEST DB (pixeocommerce-test) only until launch push.

-- 0. Drop orders.buyer_access_token completely (table-level GRANT SELECT ON orders TO authenticated
-- overrides column-level REVOKE; all buyer tokens live hashed in service-role-only stall_order_tokens).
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

    ALTER TABLE public.orders DROP COLUMN buyer_access_token;
  END IF;
END $$;

-- Should-Fix (c): Atomic stock increment RPC for oversell rollback (replaces read-then-write).
CREATE OR REPLACE FUNCTION public.increment_product_stock_atomic(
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
  SET stock = stock + p_qty
  WHERE id = p_product_id
    AND stock IS NOT NULL;

  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.increment_product_stock_atomic(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_product_stock_atomic(uuid, integer) TO service_role;

-- Should-Fix (e): Fix backslash detection in validate_product_digital_file_path using position('\' in p) > 0.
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

  IF p LIKE '/%' OR p LIKE '%..%' OR position('\' in p) > 0 THEN
    RAISE EXCEPTION 'Invalid digital_file_path: path traversal, backslash, or leading slash is not allowed';
  END IF;

  IF NEW.store_id IS NULL OR p NOT LIKE (NEW.store_id::text || '/%') THEN
    RAISE EXCEPTION 'Invalid digital_file_path: must be prefixed with store_id/';
  END IF;

  NEW.digital_file_path := p;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.validate_product_digital_file_path() FROM PUBLIC, anon, authenticated;

-- Should-Fix (f): Private 'stall-digital' bucket + per-store storage policies.
-- Buyers download ONLY via short-lived signed URLs issued by service_role after token verification.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'stall-digital',
  'stall-digital',
  false,
  104857600,
  NULL
)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "Stall owners can read own digital files" ON storage.objects;
CREATE POLICY "Stall owners can read own digital files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'stall-digital'
    AND (
      EXISTS (
        SELECT 1 FROM public.stores s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND s.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_admin = true
      )
    )
  );

DROP POLICY IF EXISTS "Stall owners can upload own digital files" ON storage.objects;
CREATE POLICY "Stall owners can upload own digital files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'stall-digital'
    AND position('..' in name) = 0
    AND position('\' in name) = 0
    AND (
      EXISTS (
        SELECT 1 FROM public.stores s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND s.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_admin = true
      )
    )
  );

DROP POLICY IF EXISTS "Stall owners can update own digital files" ON storage.objects;
CREATE POLICY "Stall owners can update own digital files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'stall-digital'
    AND (
      EXISTS (
        SELECT 1 FROM public.stores s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND s.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_admin = true
      )
    )
  )
  WITH CHECK (
    bucket_id = 'stall-digital'
    AND position('..' in name) = 0
    AND position('\' in name) = 0
    AND (
      EXISTS (
        SELECT 1 FROM public.stores s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND s.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_admin = true
      )
    )
  );

DROP POLICY IF EXISTS "Stall owners can delete own digital files" ON storage.objects;
CREATE POLICY "Stall owners can delete own digital files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'stall-digital'
    AND (
      EXISTS (
        SELECT 1 FROM public.stores s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND s.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_admin = true
      )
    )
  );
