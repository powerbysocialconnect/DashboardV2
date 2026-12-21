-- PixeoCommerce Stalls — Trader kind (individual / sole trader vs company / partnership)
-- Additive migration: keeps stores.seller_type as 'private' | 'trader' so existing trader rules
-- stay unchanged. Existing trader stalls keep trader_kind = NULL (unknown) until the owner picks one.

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS trader_kind text DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'stores_trader_kind_check'
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_trader_kind_check
      CHECK (trader_kind IS NULL OR trader_kind IN ('individual', 'company'));
  END IF;
END $$;

COMMENT ON COLUMN public.stores.trader_kind IS
  'When seller_type = ''trader'', distinguishes ''individual'' (sole trader) from ''company'' (limited company or partnership). NULL for private sellers and existing traders not yet classified.';
