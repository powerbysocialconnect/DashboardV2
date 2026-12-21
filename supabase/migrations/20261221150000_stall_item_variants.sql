-- Stall item variants: each Colour / Size combination has its own price, stock and photo.
-- Reuses product_option_groups/values, product_variants and save_product_variants from stores.
-- Needs 20261209_variants_v2.sql and 20261215_save_product_variants_group_rename.sql. Safe to re-run.

BEGIN;

-- 1. An offer is made on one variant. NULL = the item had no variants.
--    The thread keeps the label too, so an old chat still says what it was about.
ALTER TABLE public.stall_threads
  ADD COLUMN IF NOT EXISTS variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS variant_label text;
ALTER TABLE public.stall_offers
  ADD COLUMN IF NOT EXISTS variant_id uuid;
-- An offer that a paid order used must outlive its variant. Without the variant it matches no option any more.
ALTER TABLE public.stall_offers DROP CONSTRAINT IF EXISTS stall_offers_variant_id_fkey;
ALTER TABLE public.stall_offers ADD CONSTRAINT stall_offers_variant_id_fkey
  FOREIGN KEY (variant_id) REFERENCES public.product_variants(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS stall_threads_variant ON public.stall_threads (variant_id) WHERE variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stall_offers_variant ON public.stall_offers (variant_id) WHERE variant_id IS NOT NULL;

-- Add item presets ("What are you selling?") and the short facts they ask for, such as Brand or Storage.
-- item_facts: [{ "label": "Brand", "value": "..." }], shown on the item page.
-- item_option_photos: { "option": "Colour", "photos": { "Pink": ["https://..."] } }. The URLs are also in image_urls.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS item_preset text,
  ADD COLUMN IF NOT EXISTS item_facts jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS item_option_photos jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_item_preset_check;
ALTER TABLE public.products ADD CONSTRAINT products_item_preset_check
  CHECK (item_preset IS NULL OR item_preset IN ('clothing', 'shoes', 'electronics', 'custom'));

-- 2. A variant that was ordered or has an offer is switched off, never deleted.
--    Stall orders keep their lines in orders.products; stores use order_items.
--    The store editor saves from the browser, so signed-in users need this function. Someone who does not
--    own the store always gets true ("keep it"), which says nothing about another store's orders.
CREATE OR REPLACE FUNCTION public.variant_has_orders(p_variant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT (auth.uid() IS NOT NULL AND NOT public.is_admin() AND NOT EXISTS (
            SELECT 1
              FROM public.product_variants pv
              JOIN public.products p ON p.id = pv.product_id
              JOIN public.stores s ON s.id = p.store_id
             WHERE pv.id = p_variant_id AND s.owner_id = auth.uid()))
      OR EXISTS (SELECT 1 FROM public.order_items oi WHERE oi.variant_id = p_variant_id)
      OR EXISTS (SELECT 1 FROM public.stall_offers so WHERE so.variant_id = p_variant_id)
      OR EXISTS (
        SELECT 1
          FROM public.product_variants pv
          JOIN public.products p ON p.id = pv.product_id
          JOIN public.orders o ON o.store_id = p.store_id
         WHERE pv.id = p_variant_id
           AND o.products @> jsonb_build_array(jsonb_build_object('variant_id', p_variant_id)));
$$;
REVOKE ALL ON FUNCTION public.variant_has_orders(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.variant_has_orders(uuid) TO authenticated, service_role;

-- 3. products.stock of an item with variants is the total of its active variants, so every list,
--    "sold" badge and filter that reads products.stock stays right. All switched off = 0. An item whose
--    options were removed (no option groups left) is a plain item again and keeps its own quantity.
CREATE OR REPLACE FUNCTION public.sync_stall_item_stock(p_product_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.products p
     SET stock = (SELECT COALESCE(sum(GREATEST(COALESCE(pv.stock, 0), 0)), 0)::integer
                    FROM public.product_variants pv WHERE pv.product_id = p.id AND pv.active IS NOT FALSE)
   WHERE p.id = p_product_id
     AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = p.id)
     AND (EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = p.id AND pv.active IS NOT FALSE)
       OR EXISTS (SELECT 1 FROM public.product_option_groups og WHERE og.product_id = p.id));
$$;
REVOKE ALL ON FUNCTION public.sync_stall_item_stock(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_stall_item_stock(uuid) TO service_role;

-- 4. Save options and variants, then the total, in one transaction (server only).
CREATE OR REPLACE FUNCTION public.save_stall_item_variants(p_product_id uuid, p_groups jsonb, p_variants jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $$
DECLARE
  v_result jsonb;
BEGIN
  v_result := public.save_product_variants(p_product_id, p_groups, p_variants);
  PERFORM public.sync_stall_item_stock(p_product_id);
  RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.save_stall_item_variants(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_stall_item_variants(uuid, jsonb, jsonb) TO service_role;

-- 5. Stock moves for paid orders. The product row is locked first, in the same order as the save
--    above, so a sale and an edit wait for each other. A switched-off variant can still be taken
--    for an order that started before the seller removed it.
CREATE OR REPLACE FUNCTION public.decrement_variant_stock_atomic(p_product_id uuid, p_variant_id uuid, p_qty integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RETURN false;
  END IF;
  PERFORM 1 FROM public.products WHERE id = p_product_id FOR UPDATE;
  UPDATE public.product_variants
     SET stock = stock - p_qty, updated_at = now()
   WHERE id = p_variant_id AND product_id = p_product_id AND stock >= p_qty;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  PERFORM public.sync_stall_item_stock(p_product_id);
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.increment_variant_stock_atomic(p_product_id uuid, p_variant_id uuid, p_qty integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RETURN false;
  END IF;
  PERFORM 1 FROM public.products WHERE id = p_product_id FOR UPDATE;
  UPDATE public.product_variants
     SET stock = COALESCE(stock, 0) + p_qty, updated_at = now()
   WHERE id = p_variant_id AND product_id = p_product_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  PERFORM public.sync_stall_item_stock(p_product_id);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.decrement_variant_stock_atomic(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_variant_stock_atomic(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_variant_stock_atomic(uuid, uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_variant_stock_atomic(uuid, uuid, integer) TO service_role;

-- Item pages read variants by item. Without these, Postgres scans every variant of every store and runs the
-- row-level access rules on each one: an item page took over 10 seconds on the test database.
CREATE INDEX IF NOT EXISTS idx_product_option_groups_product_id ON public.product_option_groups (product_id);
CREATE INDEX IF NOT EXISTS idx_product_option_values_option_group_id ON public.product_option_values (option_group_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON public.product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_product_variant_options_option_value_id ON public.product_variant_options (option_value_id);

COMMIT;
