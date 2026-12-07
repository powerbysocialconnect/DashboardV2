-- Free-shipping discounts with merchant controls, like Shopify (commerce parity, Phase 3 follow-up).
-- free_shipping stays opt-in per discount (default false). When on:
--   free_shipping_countries  ISO-2 list; NULL or empty = all countries.
--   free_shipping_max_rate   "Exclude shipping rates over this amount"; NULL = no cap.
-- Local delivery and pickup are never zeroed by a code (applied in lib/discounts/freeShippingRule.ts).

BEGIN;

ALTER TABLE public.discounts
  ADD COLUMN IF NOT EXISTS free_shipping_countries text[],
  ADD COLUMN IF NOT EXISTS free_shipping_max_rate numeric(12,2);

CREATE OR REPLACE FUNCTION public.valid_iso2_list(p_codes text[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(bool_and(c ~ '^[A-Z]{2}$'), true) FROM unnest(p_codes) AS c;
$$;

ALTER TABLE public.discounts DROP CONSTRAINT IF EXISTS discounts_free_shipping_countries_iso2;
ALTER TABLE public.discounts ADD CONSTRAINT discounts_free_shipping_countries_iso2 CHECK (
  free_shipping_countries IS NULL OR public.valid_iso2_list(free_shipping_countries)
);
ALTER TABLE public.discounts DROP CONSTRAINT IF EXISTS discounts_free_shipping_max_rate_nonneg;
ALTER TABLE public.discounts ADD CONSTRAINT discounts_free_shipping_max_rate_nonneg CHECK (
  free_shipping_max_rate IS NULL OR free_shipping_max_rate >= 0
);

COMMIT;
