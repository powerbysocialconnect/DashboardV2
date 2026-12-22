-- Optional per-item "Fabric & care" notes for stall items. Adds one nullable text column with no default,
-- so no table rewrite. Row security and column access on products are unchanged. Safe to re-run.
-- Run this before the code that reads the column goes live.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS care_notes text;

COMMENT ON COLUMN public.products.care_notes IS
  'Optional fabric, material and care instructions entered by the stall owner per item.';

COMMIT;
