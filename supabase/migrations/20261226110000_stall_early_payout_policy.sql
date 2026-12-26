-- Per-stall admin control for whether a buyer tapping "All good" releases payout early.
-- Additive only: nullable, no default, no backfill. NULL or 'automatic' means automatic (wait until 10 completed sales).
-- Trigger guard blocks non-service-role clients (including store owners) from setting or changing this column.
-- Safe to re-run; no table rewrite. Apply before code that reads or writes early_payout_policy goes live.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS early_payout_policy text
  CHECK (early_payout_policy IS NULL OR early_payout_policy IN ('automatic', 'always', 'never'));

COMMENT ON COLUMN public.stores.early_payout_policy IS
  'Stalls: admin control for early payout on buyer "All good". NULL or automatic = require 10 completed sales; always = allow immediately; never = always wait for release_at.';

CREATE OR REPLACE FUNCTION public.protect_stores_early_payout_policy() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'public'
  AS $$
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.early_payout_policy := NULL;
    RETURN NEW;
  END IF;
  IF NEW.early_payout_policy IS DISTINCT FROM OLD.early_payout_policy THEN
    RAISE EXCEPTION 'Cannot modify protected store column: early_payout_policy';
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_early_payout_policy() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_stores_early_payout_policy ON public.stores;
CREATE TRIGGER protect_stores_early_payout_policy
  BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.protect_stores_early_payout_policy();

COMMIT;