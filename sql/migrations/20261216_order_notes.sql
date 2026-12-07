-- Order notes (Shopify-style "Enable order notes").
--  * orders.customer_note: the shopper's note from the cart (delivery instructions, gift message).
--    Plain text, max 500 characters (Stripe metadata values are capped at 500). Written only by the
--    Stripe webhook (service role); owners read it through the existing orders read policy.
--  * stores.order_notes_enabled: NULL = follow the theme's default (Glowing, MorrowFen, RoseThimble,
--    SableAcre on; Motion, Velune off); true/false = the owner's choice in Settings.
-- Safe to re-run.
BEGIN;

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_note text;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_customer_note_length;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_customer_note_length CHECK (customer_note IS NULL OR char_length(customer_note) <= 500);

ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS order_notes_enabled boolean;
-- Signed-out shoppers only have per-column SELECT on stores (live): the storefront reads this
-- column through PUBLIC_STORE_SELECT, so anon must be granted it or the storefront can't load.
GRANT SELECT (order_notes_enabled) ON public.stores TO anon;
GRANT SELECT (order_notes_enabled) ON public.stores TO authenticated;

COMMENT ON COLUMN public.orders.customer_note IS 'Shopper note from the cart (plain text, max 500).';
COMMENT ON COLUMN public.stores.order_notes_enabled IS 'Cart order note box: NULL follows the theme default.';

COMMIT;
