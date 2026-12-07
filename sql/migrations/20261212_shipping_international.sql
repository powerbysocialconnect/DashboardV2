-- Shipping for stores in any country (commerce parity, Phase 3 follow-up). Additive.
--
-- * stores.country: the store's own (domestic) country, ISO 3166-1 alpha-2. NULL until the merchant
--   sets it in "Set up shipping"; nothing is assumed (no GB default).
-- * shipping_zones.countries: ISO-2 codes, or '*' for "Rest of world" (any country no other zone covers).

BEGIN;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_country_iso2;
ALTER TABLE public.stores
  ADD CONSTRAINT stores_country_iso2 CHECK (country IS NULL OR country ~ '^[A-Z]{2}$');

CREATE OR REPLACE FUNCTION public.valid_shipping_countries(p_countries text[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(bool_and(c ~ '^([A-Z]{2}|\*)$'), false) FROM unnest(p_countries) AS c;
$$;

ALTER TABLE public.shipping_zones DROP CONSTRAINT IF EXISTS shipping_zones_countries_valid;
ALTER TABLE public.shipping_zones
  ADD CONSTRAINT shipping_zones_countries_valid CHECK (public.valid_shipping_countries(countries));

COMMIT;
