-- Keep webhook retry state and each order item's inventory update consistent.

ALTER TABLE public.stripe_webhook_events
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'processed',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.stripe_webhook_events'::regclass
      AND conname = 'stripe_webhook_events_status_check'
  ) THEN
    ALTER TABLE public.stripe_webhook_events
      ADD CONSTRAINT stripe_webhook_events_status_check
      CHECK (status IN ('processing', 'processed'));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.decrement_order_item_stock(p_order_item_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_item RECORD;
  v_product_stock_id UUID;
  v_marker_exists BOOLEAN;
BEGIN
  SELECT
    oi.id,
    oi.order_id,
    oi.product_id,
    oi.variant_id,
    oi.quantity,
    o.store_id,
    o.customer_id
  INTO v_order_item
  FROM public.order_items AS oi
  JOIN public.orders AS o ON o.id = oi.order_id
  WHERE oi.id = p_order_item_id
  FOR UPDATE OF oi;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order item % was not found', p_order_item_id;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.store_events AS se
    WHERE se.order_id = v_order_item.order_id
      AND se.event_type = 'inventory.decremented'
      AND se.event_status = 'success'
      AND se.payload ->> 'order_item_id' = p_order_item_id::TEXT
  ) INTO v_marker_exists;

  IF v_marker_exists THEN
    RETURN FALSE;
  END IF;

  IF v_order_item.product_id IS NULL OR v_order_item.quantity IS NULL OR v_order_item.quantity <= 0 THEN
    RAISE EXCEPTION 'Order item % has invalid product or quantity', p_order_item_id;
  END IF;

  IF v_order_item.variant_id IS NOT NULL THEN
    UPDATE public.product_variants
    SET stock = GREATEST(COALESCE(stock, 0) - v_order_item.quantity, 0)
    WHERE id = v_order_item.variant_id
      AND product_id = v_order_item.product_id;

    IF NOT FOUND THEN
      UPDATE public.products AS p
      SET variants = (
        SELECT jsonb_agg(
          CASE
            WHEN entry.value ->> 'id' = v_order_item.variant_id::TEXT THEN
              jsonb_set(
                entry.value,
                '{stock}',
                to_jsonb(
                  GREATEST(
                    COALESCE(NULLIF(entry.value ->> 'stock', '')::INTEGER, 0)
                      - v_order_item.quantity,
                    0
                  )
                ),
                TRUE
              )
            ELSE entry.value
          END
          ORDER BY entry.ordinality
        )
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(p.variants) = 'array' THEN p.variants ELSE '[]'::jsonb END
        ) WITH ORDINALITY AS entry(value, ordinality)
      )
      WHERE p.id = v_order_item.product_id
        AND jsonb_typeof(p.variants) = 'array'
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(p.variants) = 'array' THEN p.variants ELSE '[]'::jsonb END
          ) AS variant(value)
          WHERE variant.value ->> 'id' = v_order_item.variant_id::TEXT
        )
      RETURNING p.id INTO v_product_stock_id;

      IF v_product_stock_id IS NULL THEN
        RAISE EXCEPTION 'Variant % for product % was not found',
          v_order_item.variant_id, v_order_item.product_id;
      END IF;
    END IF;
  ELSE
    UPDATE public.products
    SET stock = stock - v_order_item.quantity
    WHERE id = v_order_item.product_id
      AND stock >= v_order_item.quantity
    RETURNING id INTO v_product_stock_id;

    IF v_product_stock_id IS NULL THEN
      RAISE EXCEPTION 'Insufficient or missing stock for product %', v_order_item.product_id;
    END IF;
  END IF;

  INSERT INTO public.store_events (
    store_id,
    order_id,
    customer_id,
    source,
    event_type,
    event_status,
    payload
  ) VALUES (
    v_order_item.store_id,
    v_order_item.order_id,
    v_order_item.customer_id,
    'system',
    'inventory.decremented',
    'success',
    jsonb_build_object(
      'order_item_id', p_order_item_id,
      'product_id', v_order_item.product_id,
      'variant_id', v_order_item.variant_id,
      'quantity', v_order_item.quantity
    )
  );

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_order_item_stock(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_order_item_stock(UUID) TO service_role;
