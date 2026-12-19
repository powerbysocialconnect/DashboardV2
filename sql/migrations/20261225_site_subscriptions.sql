-- 20261225_site_subscriptions.sql
-- A Stripe subscription pays for a site, not for the whole account. Before this, every Stripe
-- result was written to the owner's profile and then to ALL of the owner's sites, so a second
-- site took over the plan (and the suspension) of the first one.
--
-- 1) store_billing_settings.stripe_subscription_id names the subscription that pays for that site.
--    Two new columns hold when Stripe was last read and when the subscription was created.
--    Not unique: an older account subscription can cover several sites.
-- 2) account_subscription_site_ids: which sites an older account subscription (no site on it) covers.
-- 3) sync_site_stripe_billing: the main site's webhook and nightly check call this. It writes a
--    Stripe result to only the sites that the subscription pays for and returns their ids.
--    The profile keeps a copy when it already holds the subscription or the owner has one site.
--    A site that is deleted for good has paid time left on its subscription. The profile lets go of
--    such a subscription, so that the owner's other sites do not use it.
-- 4) sync_profile_stripe_billing no longer opens or closes a site that another subscription pays for.
-- 5) site_open_without_plan: a site in its payment grace period, in time already paid for or given
--    free by our team. The two sync functions never switch such a site off.
-- 6) link_account_subscriptions: links existing account subscriptions to the sites they cover. Run once
--    here. Safe to run again: it only touches sites without a subscription.
--
-- Needs: 20261224_vision_form_site.sql
-- Apply BEFORE the main site code that calls sync_site_stripe_billing. Safe with the old code.
-- Roll back: restore sync_profile_stripe_billing from the main site's
-- 20261203_stripe_subscription_reconciliation.sql, then
--   DROP FUNCTION public.sync_site_stripe_billing(text, timestamptz, text, timestamptz, text, timestamptz, uuid, text, text, uuid),
--                 public.account_subscription_site_ids(uuid, text, text),
--                 public.site_open_without_plan(uuid), public.link_account_subscriptions();
--   DROP INDEX public.store_billing_settings_stripe_subscription_idx, public.store_billing_settings_reconciliation_idx;
--   ALTER TABLE public.store_billing_settings DROP COLUMN stripe_billing_checked_at, DROP COLUMN stripe_subscription_created_at;

BEGIN;

ALTER TABLE public.store_billing_settings
  ADD COLUMN IF NOT EXISTS stripe_billing_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS stripe_subscription_created_at timestamptz;
CREATE INDEX IF NOT EXISTS store_billing_settings_stripe_subscription_idx
  ON public.store_billing_settings (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_billing_settings_reconciliation_idx
  ON public.store_billing_settings (stripe_billing_checked_at NULLS FIRST, id) WHERE stripe_subscription_id IS NOT NULL;

COMMENT ON COLUMN public.store_billing_settings.stripe_subscription_id IS
  'The Stripe subscription that pays for this site. Several sites can share an older account subscription.';
COMMENT ON COLUMN public.store_billing_settings.subscription_plan IS
  'The plan that this site is billed for. For what the site may do, read stores.current_plan_name.';

-- The sites an account subscription covers when Stripe does not name one:
-- the owner's only site, else the sites on the same plan, else the oldest site without a plan,
-- else the oldest site. Sites that another live subscription pays for never count.
CREATE OR REPLACE FUNCTION public.account_subscription_site_ids(p_user_id uuid, p_subscription_id text, p_plan text)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH free AS (
    SELECT s.id, s.created_at, public.normalize_entitlement_plan(s.current_plan_name) AS plan
    FROM public.stores s
    LEFT JOIN public.store_billing_settings b ON b.store_id = s.id
    WHERE s.owner_id = p_user_id AND s.trashed_at IS NULL
      AND (
        b.stripe_subscription_id IS NULL
        OR b.stripe_subscription_id = p_subscription_id
        OR b.subscription_status IN ('canceled', 'incomplete', 'incomplete_expired')
      )
  )
  SELECT COALESCE(
    (SELECT array_agg(id ORDER BY created_at, id) FROM free WHERE plan = public.normalize_entitlement_plan(p_plan)),
    (SELECT ARRAY[id] FROM free ORDER BY (plan IS NULL) DESC, created_at, id LIMIT 1),
    '{}'::uuid[]
  );
$function$;
REVOKE ALL ON FUNCTION public.account_subscription_site_ids(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_subscription_site_ids(uuid, text, text) TO service_role;

-- The main site clears a plan name when Stripe reports a problem. That alone must not close a site
-- that still has days left. The daily lifecycle job suspends it when grace_ends_at has passed.
CREATE OR REPLACE FUNCTION public.site_open_without_plan(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.stores s
    WHERE s.id = p_store_id
      AND (s.billing_status = 'free'
           OR (s.billing_status IN ('past_due', 'grace', 'canceled') AND s.grace_ends_at > now()))
  );
$function$;
REVOKE ALL ON FUNCTION public.site_open_without_plan(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_open_without_plan(uuid) TO service_role;

-- Same as before, except that it leaves alone a site with its own subscription, with its own plan or
-- in its grace period.
CREATE OR REPLACE FUNCTION public.sync_profile_stripe_billing(
  p_subscription_id text,
  p_checked_at timestamptz,
  p_status text,
  p_period_end timestamptz DEFAULT NULL,
  p_customer_id text DEFAULT NULL,
  p_subscription_created_at timestamptz DEFAULT NULL,
  p_user_id uuid DEFAULT NULL,
  p_plan text DEFAULT NULL,
  p_frequency text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  target public.profiles%ROWTYPE;
  v_elsewhere uuid[];
BEGIN
  IF p_user_id IS NULL THEN
    SELECT * INTO target FROM public.profiles WHERE stripe_subscription_id = p_subscription_id FOR UPDATE;
  ELSE
    SELECT * INTO target FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  END IF;

  IF target.id IS NULL OR target.stripe_billing_checked_at > p_checked_at THEN RETURN NULL; END IF;

  IF target.stripe_subscription_id IS DISTINCT FROM p_subscription_id THEN
    IF p_user_id IS NULL THEN RETURN NULL; END IF;
    IF target.stripe_subscription_id IS NOT NULL AND (
      p_status NOT IN ('active', 'trialing')
      OR (target.stripe_subscription_created_at IS NOT NULL
          AND p_subscription_created_at <= target.stripe_subscription_created_at)
    ) THEN RETURN NULL; END IF;
  END IF;

  UPDATE public.profiles SET
    stripe_subscription_id = p_subscription_id,
    stripe_customer_id = COALESCE(p_customer_id, stripe_customer_id),
    subscription_status = p_status,
    subscription_current_period_end = COALESCE(p_period_end,
      CASE WHEN p_subscription_created_at IS NULL AND stripe_subscription_id = p_subscription_id
        THEN subscription_current_period_end END),
    subscription_plan = COALESCE(p_plan, subscription_plan),
    subscription_frequency = COALESCE(p_frequency, subscription_frequency),
    stripe_billing_checked_at = p_checked_at,
    stripe_subscription_created_at = COALESCE(p_subscription_created_at, stripe_subscription_created_at)
  WHERE id = target.id;

  SELECT COALESCE(array_agg(s.id), '{}') INTO v_elsewhere
  FROM public.stores s
  JOIN public.store_billing_settings b ON b.store_id = s.id
  WHERE s.owner_id = target.id AND b.stripe_subscription_id IS NOT NULL
    AND b.stripe_subscription_id <> p_subscription_id;

  IF public.get_effective_access_plan(target.id) IS NULL THEN
    UPDATE public.stores s SET is_disabled = true, stripe_profile_billing_disabled = true
    WHERE s.owner_id = target.id AND NOT s.is_disabled
      AND s.public_status IN ('active', 'paused_checkout')
      AND s.id <> ALL (v_elsewhere)
      AND public.get_effective_access_plan(target.id, s.id) IS NULL
      AND NOT public.site_open_without_plan(s.id);
    UPDATE public.vision_forms f SET is_disabled = true, stripe_profile_billing_disabled = true
    WHERE f.user_id = target.id AND f.is_launched AND NOT COALESCE(f.is_disabled, false)
      AND (f.store_id IS NULL OR (
        f.store_id <> ALL (v_elsewhere)
        AND public.get_effective_access_plan(target.id, f.store_id) IS NULL
        AND NOT public.site_open_without_plan(f.store_id)
      ));
  ELSE
    UPDATE public.stores SET is_disabled = false, stripe_profile_billing_disabled = false
    WHERE owner_id = target.id AND stripe_profile_billing_disabled
      AND public_status IN ('active', 'paused_checkout')
      AND COALESCE(billing_status, 'active') NOT IN ('suspended', 'canceled')
      AND id <> ALL (v_elsewhere);
    UPDATE public.vision_forms SET is_disabled = false, stripe_profile_billing_disabled = false
    WHERE user_id = target.id AND stripe_profile_billing_disabled
      AND (store_id IS NULL OR store_id <> ALL (v_elsewhere));
  END IF;
  RETURN target.id;
END;
$function$;
REVOKE ALL ON FUNCTION public.sync_profile_stripe_billing(text, timestamptz, text, timestamptz, text, timestamptz, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_profile_stripe_billing(text, timestamptz, text, timestamptz, text, timestamptz, uuid, text, text) TO service_role;

-- p_store_id and p_user_id come from the subscription's own metadata (written by our server).
-- Returns no row when the result is older than what we hold or the subscription is unknown.
CREATE OR REPLACE FUNCTION public.sync_site_stripe_billing(
  p_subscription_id text,
  p_checked_at timestamptz,
  p_status text,
  p_period_end timestamptz DEFAULT NULL,
  p_customer_id text DEFAULT NULL,
  p_subscription_created_at timestamptz DEFAULT NULL,
  p_user_id uuid DEFAULT NULL,
  p_plan text DEFAULT NULL,
  p_frequency text DEFAULT NULL,
  p_store_id uuid DEFAULT NULL
)
RETURNS TABLE (user_id uuid, store_ids uuid[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_holder uuid;
  v_owner uuid;
  v_synced uuid;
  v_targets uuid[];
  v_written uuid[] := '{}';
  v_site uuid;
  v_row public.store_billing_settings%ROWTYPE;
BEGIN
  SELECT p.id INTO v_holder FROM public.profiles p WHERE p.stripe_subscription_id = p_subscription_id;
  SELECT COALESCE(array_agg(b.store_id ORDER BY b.store_id), '{}') INTO v_targets
  FROM public.store_billing_settings b WHERE b.stripe_subscription_id = p_subscription_id;

  v_owner := COALESCE(p_user_id, v_holder);
  IF v_owner IS NULL THEN
    SELECT s.owner_id INTO v_owner FROM public.stores s WHERE s.id = ANY (v_targets) ORDER BY s.created_at LIMIT 1;
  END IF;
  IF v_owner IS NULL THEN RETURN; END IF;
  -- One result at a time per owner, so two events cannot both claim a site.
  PERFORM 1 FROM public.profiles p WHERE p.id = v_owner FOR UPDATE;

  -- The site was deleted for good and nothing else uses its subscription. For the owner the plan is
  -- over now, whatever Stripe says until the paid time ends. subscription_plan stays: the one-pound
  -- trial is for new customers only.
  IF p_store_id IS NOT NULL AND v_holder IS NOT NULL AND v_targets = '{}'
     AND NOT EXISTS (SELECT 1 FROM public.stores s WHERE s.id = p_store_id) THEN
    v_synced := public.sync_profile_stripe_billing(p_subscription_id, p_checked_at, 'canceled', p_period_end,
      p_customer_id, p_subscription_created_at, v_holder, p_plan, p_frequency);
    IF v_synced IS NULL THEN RETURN; END IF;
    UPDATE public.profiles p SET stripe_subscription_id = NULL, stripe_subscription_created_at = NULL WHERE p.id = v_holder;
    user_id := v_holder;
    store_ids := '{}';
    RETURN NEXT;
    RETURN;
  END IF;

  IF p_store_id IS NOT NULL THEN
    -- The site named on the subscription must belong to the person who pays.
    IF p_store_id <> ALL (v_targets)
       AND EXISTS (SELECT 1 FROM public.stores s WHERE s.id = p_store_id AND s.owner_id = v_owner) THEN
      v_targets := v_targets || p_store_id;
    END IF;
  ELSIF v_targets = '{}' THEN
    v_targets := public.account_subscription_site_ids(v_owner, p_subscription_id, p_plan);
  END IF;

  -- The profile's copy: kept for the subscription it already holds and for owners with one site.
  IF v_holder IS NOT NULL
     OR ((p_store_id IS NULL OR p_store_id = ANY (v_targets))
         AND (SELECT count(*) FROM public.stores s WHERE s.owner_id = v_owner AND s.trashed_at IS NULL) <= 1) THEN
    v_synced := public.sync_profile_stripe_billing(p_subscription_id, p_checked_at, p_status, p_period_end,
      p_customer_id, p_subscription_created_at, COALESCE(v_holder, v_owner), p_plan, p_frequency);
    -- An older account subscription (no site on it) that the profile refuses must not claim a site.
    IF v_synced IS NULL AND p_store_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM public.store_billing_settings b WHERE b.stripe_subscription_id = p_subscription_id
    ) THEN RETURN; END IF;
  ELSE
    UPDATE public.profiles p SET stripe_customer_id = p_customer_id
    WHERE p.id = v_owner AND p.stripe_customer_id IS NULL AND p_customer_id IS NOT NULL;
  END IF;

  FOREACH v_site IN ARRAY v_targets LOOP
    INSERT INTO public.store_billing_settings (store_id, subscription_status) VALUES (v_site, NULL)
      ON CONFLICT (store_id) DO NOTHING;
    SELECT * INTO v_row FROM public.store_billing_settings b WHERE b.store_id = v_site FOR UPDATE;

    CONTINUE WHEN v_row.stripe_billing_checked_at > p_checked_at;
    CONTINUE WHEN v_row.stripe_subscription_id IS NOT NULL
      AND v_row.stripe_subscription_id <> p_subscription_id
      AND (p_status NOT IN ('active', 'trialing')
           OR p_subscription_created_at <= v_row.stripe_subscription_created_at);

    UPDATE public.store_billing_settings b SET
      stripe_subscription_id = p_subscription_id,
      plan_name = COALESCE(p_plan, b.plan_name),
      subscription_plan = COALESCE(p_plan, b.subscription_plan),
      subscription_frequency = COALESCE(p_frequency, b.subscription_frequency),
      subscription_status = p_status,
      -- A Stripe trial counts as paid, so an expired shop trial does not block the site.
      billing_status = CASE WHEN p_status = 'trialing' THEN 'active' ELSE p_status END,
      subscription_current_period_end = p_period_end,
      stripe_billing_checked_at = p_checked_at,
      stripe_subscription_created_at = COALESCE(p_subscription_created_at, b.stripe_subscription_created_at),
      updated_at = now()
    WHERE b.store_id = v_site;
    v_written := v_written || v_site;

    -- A paid site is open at once: the caller writes stores.current_plan_name only after this.
    IF p_status NOT IN ('active', 'trialing')
       AND NOT public.site_open_without_plan(v_site)
       AND public.get_effective_access_plan((SELECT s.owner_id FROM public.stores s WHERE s.id = v_site), v_site) IS NULL THEN
      UPDATE public.stores s SET is_disabled = true, stripe_profile_billing_disabled = true
      WHERE s.id = v_site AND NOT s.is_disabled AND s.public_status IN ('active', 'paused_checkout');
      UPDATE public.vision_forms f SET is_disabled = true, stripe_profile_billing_disabled = true
      WHERE f.store_id = v_site AND f.is_launched AND NOT COALESCE(f.is_disabled, false);
    ELSE
      UPDATE public.stores s SET is_disabled = false, stripe_profile_billing_disabled = false
      WHERE s.id = v_site AND s.stripe_profile_billing_disabled
        AND s.public_status IN ('active', 'paused_checkout')
        AND COALESCE(s.billing_status, 'active') NOT IN ('suspended', 'canceled');
      UPDATE public.vision_forms f SET is_disabled = false, stripe_profile_billing_disabled = false
      WHERE f.store_id = v_site AND f.stripe_profile_billing_disabled;
    END IF;
  END LOOP;

  IF v_written = '{}' AND v_synced IS NULL THEN RETURN; END IF;
  user_id := v_owner;
  store_ids := v_written;
  RETURN NEXT;
END;
$function$;
REVOKE ALL ON FUNCTION public.sync_site_stripe_billing(text, timestamptz, text, timestamptz, text, timestamptz, uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_site_stripe_billing(text, timestamptz, text, timestamptz, text, timestamptz, uuid, text, text, uuid) TO service_role;

-- Link today's account subscriptions to the sites they cover. Plans and site status stay as they are.
-- A site that already says suspended, canceled, past_due or anything else but free or trial keeps its
-- own status: it only gets the subscription id, and stays unread so that the nightly check asks Stripe first.
CREATE OR REPLACE FUNCTION public.link_account_subscriptions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  r record;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT site.id AS store_id, p.stripe_subscription_id, p.subscription_plan, p.subscription_frequency, p.subscription_status,
           p.subscription_current_period_end, p.stripe_billing_checked_at, p.stripe_subscription_created_at
    FROM public.profiles p
    CROSS JOIN LATERAL unnest(public.account_subscription_site_ids(p.id, p.stripe_subscription_id, p.subscription_plan)) AS site(id)
    WHERE p.stripe_subscription_id IS NOT NULL
  LOOP
    INSERT INTO public.store_billing_settings (store_id, plan_name, subscription_status)
    VALUES (r.store_id, r.subscription_plan, NULL) ON CONFLICT (store_id) DO NOTHING;

    UPDATE public.store_billing_settings b SET
      subscription_plan = r.subscription_plan,
      subscription_frequency = r.subscription_frequency,
      subscription_status = r.subscription_status,
      billing_status = CASE WHEN r.subscription_status = 'trialing' THEN 'active' ELSE r.subscription_status END,
      subscription_current_period_end = r.subscription_current_period_end,
      stripe_billing_checked_at = r.stripe_billing_checked_at
    WHERE b.store_id = r.store_id AND b.stripe_subscription_id IS NULL
      AND COALESCE(b.billing_status, 'free') IN ('free', 'trial')
      -- 'active' is this column's default, so next to an empty billing_status it says nothing.
      AND COALESCE(b.subscription_status, 'active') IN ('active', 'free', 'trial');

    UPDATE public.store_billing_settings b SET
      stripe_subscription_id = r.stripe_subscription_id,
      stripe_subscription_created_at = r.stripe_subscription_created_at,
      updated_at = now()
    WHERE b.store_id = r.store_id AND b.stripe_subscription_id IS NULL;
    IF FOUND THEN v_count := v_count + 1; END IF;
  END LOOP;
  RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.link_account_subscriptions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_account_subscriptions() TO service_role;

SELECT public.link_account_subscriptions();

COMMIT;
