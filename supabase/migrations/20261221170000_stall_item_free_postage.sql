-- "Free postage on this item" for stall items (Plus and Pro). Adds one column with a constant default, so no
-- table rewrite. Row security and column access on products are unchanged. Safe to re-run.
-- Run this before the code that reads the column goes live.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS free_postage boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.products.free_postage IS
  'Stall items: Standard postage is free for this item while the stall''s plan includes free postage offers.';

COMMIT;
