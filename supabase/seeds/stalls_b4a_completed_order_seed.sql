-- Test-DB-only seed for Stalls Batch 4a verified-buyer reviews & DAC7 testing.
-- Safe and idempotent on pixeocommerce-test (cxxejzrxeqydygwxpalz).

INSERT INTO public.products (
  id, store_id, name, description, price, stock, active, status, item_type, postage_price
)
SELECT
  'b4a00001-0000-4000-8000-000000000001',
  s.id,
  'Technics 1200 Slipmat Pair',
  'Heavyweight felt slipmats for DJ turntables (test seed item).',
  18.00,
  4,
  true,
  'active',
  'physical',
  3.50
FROM public.stores s
WHERE s.id = '185bd4a9-5f7f-451f-8c44-f3b03c7fb1b3'
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.customers (
  id, store_id, email, name
)
SELECT
  'b4a00002-0000-4000-8000-000000000001',
  s.id,
  'buyer.test@pixeocommerce.com',
  'Alex Buyer'
FROM public.stores s
WHERE s.id = '185bd4a9-5f7f-451f-8c44-f3b03c7fb1b3'
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.orders (
  id, store_id, customer_id, status, payment_status, fulfillment_status,
  currency, subtotal, shipping_cost, total, products, delivered_at
)
SELECT
  'b4a00003-0000-4000-8000-000000000001',
  s.id,
  'b4a00002-0000-4000-8000-000000000001',
  'completed',
  'paid',
  'delivered',
  'GBP',
  18.00,
  3.50,
  22.90,
  '[{"product_id":"b4a00001-0000-4000-8000-000000000001","name":"Technics 1200 Slipmat Pair","price":18.00,"quantity":1}]'::jsonb,
  now() - interval '3 days'
FROM public.stores s
WHERE s.id = '185bd4a9-5f7f-451f-8c44-f3b03c7fb1b3'
ON CONFLICT (id) DO NOTHING;
