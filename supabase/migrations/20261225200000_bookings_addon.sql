-- =============================================================================
-- Bookings is a paid add-on for one website. No plan includes it.
--
-- What Stripe says (bookings_addon_*) and what an admin switched on for support or testing
-- (bookings_addon_admin_grant) are separate, so a webhook can never wipe the grant.
-- Additive only. Safe to run twice.
-- =============================================================================

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS bookings_addon_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bookings_addon_status text,
  ADD COLUMN IF NOT EXISTS bookings_addon_subscription_id text,
  ADD COLUMN IF NOT EXISTS bookings_addon_interval text,
  ADD COLUMN IF NOT EXISTS bookings_addon_period_end timestamptz,
  ADD COLUMN IF NOT EXISTS bookings_addon_cancel_at_period_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bookings_addon_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS bookings_addon_checkout_session_id text,
  ADD COLUMN IF NOT EXISTS bookings_addon_admin_grant boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stores_bookings_addon_interval_check') THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_bookings_addon_interval_check
      CHECK (bookings_addon_interval IS NULL OR bookings_addon_interval IN ('monthly', 'yearly'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS stores_bookings_addon_subscription_key
  ON public.stores (bookings_addon_subscription_id)
  WHERE bookings_addon_subscription_id IS NOT NULL;

COMMENT ON COLUMN public.stores.bookings_addon_active IS 'The website''s Bookings add-on is paid for (Stripe says active or trialing). Written only by sync_bookings_addon.';
COMMENT ON COLUMN public.stores.bookings_addon_status IS 'Last Stripe status of the add-on subscription.';
COMMENT ON COLUMN public.stores.bookings_addon_checked_at IS 'When Stripe was last asked. An older answer never replaces a newer one.';
COMMENT ON COLUMN public.stores.bookings_addon_checkout_session_id IS 'The one open checkout, so two checkouts cannot both be paid.';
COMMENT ON COLUMN public.stores.bookings_addon_admin_grant IS 'An admin switched bookings on for support or testing. Never touches Stripe.';

-- Owners cannot give themselves the add-on through the Supabase client. Admins use the audited admin route.
CREATE OR REPLACE FUNCTION public.protect_stores_bookings_addon_columns() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.role() = 'service_role' OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin')) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.bookings_addon_active := false;
    NEW.bookings_addon_status := NULL;
    NEW.bookings_addon_subscription_id := NULL;
    NEW.bookings_addon_interval := NULL;
    NEW.bookings_addon_period_end := NULL;
    NEW.bookings_addon_cancel_at_period_end := false;
    NEW.bookings_addon_checked_at := NULL;
    NEW.bookings_addon_checkout_session_id := NULL;
    NEW.bookings_addon_admin_grant := false;
    RETURN NEW;
  END IF;
  IF (NEW.bookings_addon_active, NEW.bookings_addon_status, NEW.bookings_addon_subscription_id, NEW.bookings_addon_interval,
      NEW.bookings_addon_period_end, NEW.bookings_addon_cancel_at_period_end, NEW.bookings_addon_checked_at,
      NEW.bookings_addon_checkout_session_id, NEW.bookings_addon_admin_grant)
     IS DISTINCT FROM
     (OLD.bookings_addon_active, OLD.bookings_addon_status, OLD.bookings_addon_subscription_id, OLD.bookings_addon_interval,
      OLD.bookings_addon_period_end, OLD.bookings_addon_cancel_at_period_end, OLD.bookings_addon_checked_at,
      OLD.bookings_addon_checkout_session_id, OLD.bookings_addon_admin_grant) THEN
    RAISE EXCEPTION 'Cannot modify protected store column: bookings_addon';
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.protect_stores_bookings_addon_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_stores_bookings_addon_columns ON public.stores;
CREATE TRIGGER protect_stores_bookings_addon_columns BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.protect_stores_bookings_addon_columns();

-- Saves what Stripe said about one subscription at p_checked_at. The row is locked, so repeated,
-- late or simultaneous webhooks end in the same state.
--   applied    saved. "previous" is the unpaid subscription it replaced, if any: the caller ends that one.
--   stale      an older answer, or an ended subscription that cannot come back.
--   ignored    another subscription that gives no access.
--   duplicate  this website already has a paid subscription ("current"): the caller ends the new one.
--   missing    the website is gone.
CREATE OR REPLACE FUNCTION public.sync_bookings_addon(
  p_store_id uuid,
  p_subscription_id text,
  p_status text,
  p_interval text,
  p_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_checked_at timestamptz
) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_store public.stores;
  v_paid boolean := p_status IN ('active', 'trialing');
  v_ended constant text[] := ARRAY['canceled', 'incomplete_expired'];
  v_previous text;
BEGIN
  IF p_subscription_id IS NULL OR p_status IS NULL OR p_checked_at IS NULL THEN
    RAISE EXCEPTION 'sync_bookings_addon needs a subscription, a status and a time';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = p_store_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'missing'); END IF;

  IF v_store.bookings_addon_subscription_id = p_subscription_id THEN
    IF NOT (p_status = ANY (v_ended))
       AND (v_store.bookings_addon_status = ANY (v_ended) OR p_checked_at < v_store.bookings_addon_checked_at) THEN
      RETURN jsonb_build_object('outcome', 'stale');
    END IF;
  ELSIF v_store.bookings_addon_subscription_id IS NOT NULL THEN
    IF NOT v_paid THEN RETURN jsonb_build_object('outcome', 'ignored'); END IF;
    IF v_store.bookings_addon_active THEN
      RETURN jsonb_build_object('outcome', 'duplicate', 'current', v_store.bookings_addon_subscription_id);
    END IF;
    IF NOT (coalesce(v_store.bookings_addon_status, '') = ANY (v_ended)) THEN
      v_previous := v_store.bookings_addon_subscription_id;
    END IF;
  END IF;

  UPDATE public.stores SET
    bookings_addon_active = v_paid,
    bookings_addon_status = p_status,
    bookings_addon_subscription_id = p_subscription_id,
    bookings_addon_interval = p_interval,
    bookings_addon_period_end = p_period_end,
    bookings_addon_cancel_at_period_end = coalesce(p_cancel_at_period_end, false),
    bookings_addon_checked_at = greatest(p_checked_at, v_store.bookings_addon_checked_at),
    bookings_addon_checkout_session_id = CASE WHEN v_paid THEN NULL ELSE bookings_addon_checkout_session_id END
  WHERE id = p_store_id;

  RETURN jsonb_build_object('outcome', 'applied', 'previous', v_previous);
END $$;

REVOKE ALL ON FUNCTION public.sync_bookings_addon(uuid, text, text, text, timestamptz, boolean, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_bookings_addon(uuid, text, text, text, timestamptz, boolean, timestamptz) TO service_role;
