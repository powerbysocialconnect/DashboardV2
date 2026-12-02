BEGIN;

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS order_items_variant_id_idx
  ON public.order_items (variant_id) WHERE variant_id IS NOT NULL;

-- price is NOT NULL with no default; make legacy rows consistent and let future
-- inserts fall back to unit_price instead of failing outright.
UPDATE public.order_items SET price = unit_price WHERE price IS NULL AND unit_price IS NOT NULL;

ALTER TABLE public.order_items ALTER COLUMN price SET DEFAULT 0;

COMMIT;
