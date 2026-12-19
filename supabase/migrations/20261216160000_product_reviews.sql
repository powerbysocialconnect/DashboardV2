-- Customer Product Reviews (PixeoCommerce)
-- Adds product_reviews storage with strict RLS (public reads published rows only,
-- author_email never exposed to anon), store review settings & add-on flags,
-- and order review_request_sent_at tracking.

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title text,
  body text NOT NULL,
  author_name text NOT NULL,
  author_email text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'hidden')),
  owner_reply text,
  owner_reply_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS product_reviews_store_product_email_uidx
  ON public.product_reviews (store_id, product_id, lower(author_email));

CREATE INDEX IF NOT EXISTS product_reviews_store_product_status_idx
  ON public.product_reviews (store_id, product_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS product_reviews_store_status_idx
  ON public.product_reviews (store_id, status, created_at DESC);

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;

-- Enforce column-level privacy: anon can never select author_email or order_id,
-- and inserts go exclusively through the validated service-role API route.
REVOKE ALL ON public.product_reviews FROM anon, authenticated;

GRANT SELECT (
  id,
  store_id,
  product_id,
  rating,
  title,
  body,
  author_name,
  verified,
  status,
  owner_reply,
  owner_reply_at,
  created_at,
  updated_at
) ON public.product_reviews TO anon;

GRANT SELECT, UPDATE, DELETE ON public.product_reviews TO authenticated;

DROP POLICY IF EXISTS product_reviews_public_read_published ON public.product_reviews;
CREATE POLICY product_reviews_public_read_published
  ON public.product_reviews
  FOR SELECT
  TO anon
  USING (status = 'published');

DROP POLICY IF EXISTS product_reviews_owner_read ON public.product_reviews;
CREATE POLICY product_reviews_owner_read
  ON public.product_reviews
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = product_reviews.store_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS product_reviews_owner_update ON public.product_reviews;
CREATE POLICY product_reviews_owner_update
  ON public.product_reviews
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = product_reviews.store_id
        AND s.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = product_reviews.store_id
        AND s.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS product_reviews_owner_delete ON public.product_reviews;
CREATE POLICY product_reviews_owner_delete
  ON public.product_reviews
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = product_reviews.store_id
        AND s.owner_id = auth.uid()
    )
  );

-- Store-level reviews settings and £10/month add-on status
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS reviews_addon_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reviews_addon_subscription_id text,
  ADD COLUMN IF NOT EXISTS reviews_addon_subscription_item_id text,
  ADD COLUMN IF NOT EXISTS reviews_auto_publish boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reviews_request_email_enabled boolean NOT NULL DEFAULT true;

-- Protect billing-controlled reviews add-on columns from direct owner UPDATEs
CREATE OR REPLACE FUNCTION public.protect_stores_reviews_addon_columns() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'public'
AS $$
DECLARE v_is_admin boolean := false;
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) INTO v_is_admin;
    IF v_is_admin THEN RETURN NEW; END IF;
  END IF;
  IF NEW.reviews_addon_active IS DISTINCT FROM OLD.reviews_addon_active THEN
    RAISE EXCEPTION 'Cannot modify protected store column: reviews_addon_active';
  END IF;
  IF NEW.reviews_addon_subscription_id IS DISTINCT FROM OLD.reviews_addon_subscription_id THEN
    RAISE EXCEPTION 'Cannot modify protected store column: reviews_addon_subscription_id';
  END IF;
  IF NEW.reviews_addon_subscription_item_id IS DISTINCT FROM OLD.reviews_addon_subscription_item_id THEN
    RAISE EXCEPTION 'Cannot modify protected store column: reviews_addon_subscription_item_id';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_stores_reviews_addon_columns ON public.stores;
CREATE TRIGGER trg_protect_stores_reviews_addon_columns
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_stores_reviews_addon_columns();

-- Track one-time review request email per fulfilled order
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS review_request_sent_at timestamp with time zone;
