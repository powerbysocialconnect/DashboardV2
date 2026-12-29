-- Stall to store upgrade: one all-or-nothing move that is safe to run again.
-- Apply BEFORE the dashboard and main site code that call upgrade_stall_to_store.
-- Roll back (keep public.stores.stall_upgrade — DO NOT DROP IT, because protect_stores_stall_upgrade,
--   get_store_entitlements, and accept_stall_invite_atomic still read it; dropping it breaks store saves,
--   product inserts, and co-owner invites):
--   DROP FUNCTION IF EXISTS public.upgrade_stall_to_store(uuid, text);
--   DROP FUNCTION IF EXISTS public.end_stall_postage_rule() CASCADE;
--   DROP TRIGGER IF EXISTS keep_stall_open_on_store_billing ON public.stores;
--   DROP FUNCTION IF EXISTS public.keep_stall_open_on_store_billing();
--   Leave stores.stall_upgrade and protect_stores_stall_upgrade in place (safe no-op for old code).
--   Optionally restore accept_stall_invite_atomic and the stall-digital storage.objects policies from
--   the pre-migration snapshot; leave discounts_store_code_unique_idx unless reverting to global codes.

BEGIN;

-- What the stall had when it became a store: {"plan", "theme", "at"}. It keeps that design and
-- those perks. Server-written only, so no store can give itself a stall theme.
ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS stall_upgrade jsonb;
COMMENT ON COLUMN public.stores.stall_upgrade IS
  'Set once by upgrade_stall_to_store: the stall plan and theme this store had as a stall.';

CREATE OR REPLACE FUNCTION public.protect_stores_stall_upgrade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.role() = 'service_role'
     OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.stall_upgrade := NULL;
  -- An owner may only end the stall postage rule (their own store postage then applies).
  ELSIF NEW.stall_upgrade IS DISTINCT FROM OLD.stall_upgrade
        AND NEW.stall_upgrade IS DISTINCT FROM (OLD.stall_upgrade - 'stallPostage') THEN
    RAISE EXCEPTION 'Cannot modify protected store column: stall_upgrade';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS protect_stores_stall_upgrade ON public.stores;
CREATE TRIGGER protect_stores_stall_upgrade
  BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.protect_stores_stall_upgrade();

-- A stall is paid through stall_subscriptions. A store payment that fails or has not finished
-- (the upgrade attempt) must never close the stall.
CREATE OR REPLACE FUNCTION public.keep_stall_open_on_store_billing()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.is_disabled := OLD.is_disabled;
  NEW.stripe_profile_billing_disabled := OLD.stripe_profile_billing_disabled;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS keep_stall_open_on_store_billing ON public.stores;
CREATE TRIGGER keep_stall_open_on_store_billing
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  WHEN (OLD.lane = 'stall' AND NEW.lane = 'stall'
        AND NEW.stripe_profile_billing_disabled IS TRUE
        AND OLD.stripe_profile_billing_disabled IS NOT TRUE)
  EXECUTE FUNCTION public.keep_stall_open_on_store_billing();

-- Codes were unique across every store, so a copied stall code (or two stores both using
-- WELCOME10) failed. discounts_store_code_unique_idx keeps them unique per store.
CREATE UNIQUE INDEX IF NOT EXISTS discounts_store_code_unique_idx
  ON public.discounts (store_id, lower(code));
ALTER TABLE public.discounts DROP CONSTRAINT IF EXISTS discounts_code_key;

CREATE OR REPLACE FUNCTION public.upgrade_stall_to_store(p_store_id uuid, p_plan text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_store public.stores%ROWTYPE;
  v_plan text := lower(btrim(COALESCE(p_plan, '')));
  v_stall_plan text;
  v_cfg jsonb;
  v_country text;
  v_currency text;
  v_free_over numeric;
  v_services jsonb;
  v_profile uuid;
  v_zone uuid;
  v_free_profile uuid;
  v_free_zone uuid;
  v_flat numeric;
  v_stall_postage boolean := false;
BEGIN
  IF v_plan = '' OR v_plan LIKE 'stall%' THEN
    RAISE EXCEPTION 'A store plan is needed to upgrade a stall' USING ERRCODE = '22023';
  END IF;

  -- The row lock makes two callers (webhook retry, the owner's button) take turns; the second
  -- one finds a store and does nothing.
  SELECT * INTO v_store FROM public.stores s WHERE s.id = p_store_id FOR UPDATE;
  IF NOT FOUND OR v_store.lane IS DISTINCT FROM 'stall' THEN
    RETURN false;
  END IF;

  v_stall_plan := CASE
    WHEN lower(COALESCE(v_store.current_plan_name, '')) IN ('stall-plus', 'stall-pro')
      THEN lower(v_store.current_plan_name)
    ELSE 'stall-basic'
  END;

  v_cfg := COALESCE(v_store.stall_shipping_config, '{}'::jsonb);
  v_country := upper(COALESCE(NULLIF(v_cfg->>'countryCode', ''), NULLIF(v_store.country, ''), 'GB'));
  IF v_country = 'UK' THEN v_country := 'GB'; END IF;
  IF v_country !~ '^[A-Z]{2}$' THEN v_country := 'GB'; END IF;
  v_currency := upper(COALESCE(NULLIF(v_cfg->>'currency', ''), NULLIF(v_store.currency, ''), 'GBP'));

  -- Postage. Left alone when the site already has store postage of its own.
  IF NOT EXISTS (SELECT 1 FROM public.shipping_profiles p WHERE p.store_id = p_store_id) THEN
    SELECT COALESCE(jsonb_agg(e.value ORDER BY e.ordinality), '[]'::jsonb) INTO v_services
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(v_cfg->'services') = 'array' THEN v_cfg->'services' ELSE '[]'::jsonb END
    ) WITH ORDINALITY e
    WHERE jsonb_typeof(e.value->'priceMinor') = 'number';

    -- "Free postage over" is a Plus and Pro rule; a Basic stall never gave it.
    IF v_stall_plan <> 'stall-basic' AND jsonb_typeof(v_cfg->'freeOverMinor') = 'number' THEN
      v_free_over := NULLIF(round((v_cfg->>'freeOverMinor')::numeric / 100, 2), 0);
    END IF;

    -- Checkout keeps charging by the stall's own rule until the owner changes a store rate.
    v_stall_postage := true;
    INSERT INTO public.shipping_profiles (store_id, name, is_default)
    VALUES (p_store_id, 'General', true) RETURNING id INTO v_profile;
    INSERT INTO public.shipping_zones (profile_id, name, countries, position)
    VALUES (v_profile, 'Home delivery', ARRAY[v_country], 0) RETURNING id INTO v_zone;

    IF jsonb_array_length(v_services) > 0 THEN
      INSERT INTO public.shipping_rates (zone_id, name, kind, amount, estimated_days, active, position)
      SELECT v_zone,
             left(COALESCE(NULLIF(btrim(concat_ws(' ', e.value->>'carrierName', e.value->>'serviceName')), ''), 'Delivery'), 80),
             'flat',
             round((e.value->>'priceMinor')::numeric / 100, 2),
             NULLIF(left(COALESCE(e.value->>'days', ''), 80), ''),
             true,
             (e.ordinality - 1)::int
      FROM jsonb_array_elements(v_services) WITH ORDINALITY e;
    ELSE
      -- No saved services: the stall charged the dearest item's postage on the order.
      SELECT COALESCE(max(p.postage_price), 0) INTO v_flat
      FROM public.products p
      WHERE p.store_id = p_store_id AND p.item_type IS DISTINCT FROM 'digital'
        AND (v_stall_plan = 'stall-basic' OR p.free_postage IS NOT TRUE);
      INSERT INTO public.shipping_rates (zone_id, name, kind, amount, active, position)
      VALUES (v_zone, 'Standard delivery', 'flat', v_flat, true, 0);
    END IF;

    IF v_free_over IS NOT NULL THEN
      INSERT INTO public.shipping_rates (zone_id, name, kind, amount, free_over_amount, active, position)
      VALUES (v_zone, 'Free standard postage', 'free_over', 0, v_free_over, true, 100);
    END IF;

    -- Items marked "free postage" get their own delivery profile, so they still ship free. A bag
    -- with other items pays those items' postage, as on the stall.
    -- A Basic stall never gave this, so nothing is made free for one.
    IF v_stall_plan <> 'stall-basic' AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.store_id = p_store_id AND p.free_postage IS TRUE AND p.item_type IS DISTINCT FROM 'digital'
    ) THEN
      INSERT INTO public.shipping_profiles (store_id, name, is_default)
      VALUES (p_store_id, 'Free postage', false) RETURNING id INTO v_free_profile;
      INSERT INTO public.shipping_zones (profile_id, name, countries, position)
      VALUES (v_free_profile, 'Home delivery', ARRAY[v_country], 0) RETURNING id INTO v_free_zone;
      INSERT INTO public.shipping_rates (zone_id, name, kind, amount, active, position)
      VALUES (v_free_zone, 'Free standard postage', 'flat', 0, true, 0);
      INSERT INTO public.shipping_rates (zone_id, name, kind, amount, estimated_days, active, position)
      SELECT v_free_zone,
             left(COALESCE(NULLIF(btrim(concat_ws(' ', e.value->>'carrierName', e.value->>'serviceName')), ''), 'Delivery'), 80),
             'flat',
             round((e.value->>'priceMinor')::numeric / 100, 2),
             NULLIF(left(COALESCE(e.value->>'days', ''), 80), ''),
             true,
             (e.ordinality)::int
      FROM jsonb_array_elements(v_services) WITH ORDINALITY e
      WHERE e.value->>'speed' = 'Express';
      UPDATE public.products p SET shipping_profile_id = v_free_profile
      WHERE p.store_id = p_store_id AND p.free_postage IS TRUE AND p.item_type IS DISTINCT FROM 'digital';
    END IF;
  END IF;

  -- Discount codes, with their limits, dates and used count. A code the store already has stays.
  -- The Stripe coupon is made at the first checkout that uses the code.
  INSERT INTO public.discounts (
    store_id, code, description, type, value, percentage, amount, min_order_amount,
    max_uses, usage_limit, uses_count, starts_at, expires_at, is_active, currency, created_at
  )
  SELECT d.store_id, d.code, d.description, d.type, d.value,
         CASE WHEN d.type = 'percentage' THEN d.value END,
         CASE WHEN d.type = 'fixed' THEN d.value END,
         d.min_order_amount, d.max_uses, d.max_uses, d.uses_count, d.starts_at,
         d.expires_at AT TIME ZONE 'UTC', d.is_active, v_currency, d.created_at
  FROM public.stall_discounts d
  WHERE d.store_id = p_store_id
    AND NOT EXISTS (
      SELECT 1 FROM public.discounts x WHERE x.store_id = d.store_id AND lower(x.code) = lower(d.code)
    );

  -- The store's product editor reads product_type; stall downloads only had item_type.
  UPDATE public.products p SET product_type = 'digital', requires_shipping = false
  WHERE p.store_id = p_store_id AND p.item_type = 'digital';

  UPDATE public.stores s SET
    stall_upgrade = jsonb_build_object(
      'plan', v_stall_plan,
      'theme', (SELECT c.theme_code FROM public.store_theme_configs c WHERE c.store_id = p_store_id LIMIT 1),
      'at', now()
    ) || CASE WHEN v_stall_postage THEN '{"stallPostage": true}'::jsonb ELSE '{}'::jsonb END,
    branding = COALESCE(s.branding, '{}'::jsonb) || jsonb_build_object('kind', 'store'),
    currency = v_currency,
    country = COALESCE(NULLIF(s.country, ''), v_country),
    lane = NULL,
    current_plan_name = v_plan,
    plan_source = 'stripe',
    gifted_until = NULL,
    gifted_by = NULL
  WHERE s.id = p_store_id;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.upgrade_stall_to_store(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upgrade_stall_to_store(uuid, text) TO service_role;

-- Stalls switched before this migration still carry kind = 'stall'. Give them the same marker so
-- they read as stores and keep their design. Their postage and codes are not moved here.
UPDATE public.stores s SET
  stall_upgrade = jsonb_build_object(
    'plan', 'stall-' || COALESCE(
      (SELECT t.tier FROM public.stall_subscriptions t WHERE t.store_id = s.id AND t.tier IN ('basic','plus','pro') LIMIT 1),
      'basic'),
    'theme', (SELECT c.theme_code FROM public.store_theme_configs c WHERE c.store_id = s.id LIMIT 1),
    'at', now()
  ),
  branding = s.branding || jsonb_build_object('kind', 'store')
WHERE s.lane IS DISTINCT FROM 'stall'
  AND s.branding->>'kind' = 'stall'
  AND s.stall_upgrade IS NULL
  AND lower(COALESCE(s.current_plan_name, '')) NOT LIKE 'stall%'
  AND COALESCE(s.current_plan_name, '') <> '';

UPDATE public.products p SET product_type = 'digital', requires_shipping = false
FROM public.stores s
WHERE s.id = p.store_id AND s.stall_upgrade IS NOT NULL
  AND p.item_type = 'digital' AND p.product_type IS DISTINCT FROM 'digital';

-- The first change to a store profile, zone or rate hands postage over to the store settings.
CREATE OR REPLACE FUNCTION public.end_stall_postage_rule()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_row jsonb := to_jsonb(CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END);
  v_store uuid;
BEGIN
  IF TG_TABLE_NAME = 'shipping_profiles' THEN
    v_store := (v_row->>'store_id')::uuid;
  ELSIF TG_TABLE_NAME = 'shipping_zones' THEN
    SELECT p.store_id INTO v_store FROM public.shipping_profiles p WHERE p.id = (v_row->>'profile_id')::uuid;
  ELSE
    SELECT p.store_id INTO v_store FROM public.shipping_zones z
    JOIN public.shipping_profiles p ON p.id = z.profile_id
    WHERE z.id = (v_row->>'zone_id')::uuid;
  END IF;
  UPDATE public.stores s SET stall_upgrade = s.stall_upgrade - 'stallPostage'
  WHERE s.id = v_store AND s.stall_upgrade ? 'stallPostage';
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.end_stall_postage_rule() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS end_stall_postage_rule ON public.shipping_profiles;
CREATE TRIGGER end_stall_postage_rule AFTER INSERT OR UPDATE OR DELETE ON public.shipping_profiles
  FOR EACH ROW EXECUTE FUNCTION public.end_stall_postage_rule();
DROP TRIGGER IF EXISTS end_stall_postage_rule ON public.shipping_zones;
CREATE TRIGGER end_stall_postage_rule AFTER INSERT OR UPDATE OR DELETE ON public.shipping_zones
  FOR EACH ROW EXECUTE FUNCTION public.end_stall_postage_rule();
DROP TRIGGER IF EXISTS end_stall_postage_rule ON public.shipping_rates;
CREATE TRIGGER end_stall_postage_rule AFTER INSERT OR UPDATE OR DELETE ON public.shipping_rates
  FOR EACH ROW EXECUTE FUNCTION public.end_stall_postage_rule();

-- A co-owner invite sent before the upgrade can still be accepted after it.
CREATE OR REPLACE FUNCTION public.accept_stall_invite_atomic(
  p_token_hash text,
  p_user_id uuid,
  p_user_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_invite public.stall_invites%ROWTYPE;
  v_store public.stores%ROWTYPE;
  v_plan text;
  v_seat_limit integer;
  v_active_co_owners integer;
  v_already_active boolean;
BEGIN
  SELECT * INTO v_invite
  FROM public.stall_invites
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_INVITE');
  END IF;

  IF v_invite.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVITE_REVOKED');
  END IF;

  IF v_invite.accepted_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVITE_ALREADY_USED');
  END IF;

  IF v_invite.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVITE_EXPIRED');
  END IF;

  IF v_invite.email_normalized <> lower(trim(coalesce(p_user_email, ''))) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'EMAIL_MISMATCH');
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id = v_invite.store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'STALL_NOT_FOUND');
  END IF;

  IF v_store.owner_id = p_user_id THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_OWNER');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.stall_members
    WHERE store_id = v_store.id
      AND user_id = p_user_id
      AND status = 'active'
  ) INTO v_already_active;

  -- A store that was a stall keeps the seats of the stall plan it had.
  v_plan := lower(trim(coalesce(v_store.stall_upgrade->>'plan', v_store.current_plan_name, '')));
  v_seat_limit := CASE
    WHEN v_plan IN ('stall-pro', 'stall pro') THEN 3
    WHEN v_plan IN ('stall-plus', 'stall plus') THEN 1
    ELSE 0
  END;

  IF NOT v_already_active THEN
    SELECT count(*) INTO v_active_co_owners
    FROM public.stall_members
    WHERE store_id = v_store.id
      AND role = 'co_owner'
      AND status = 'active';

    IF v_active_co_owners >= v_seat_limit THEN
      RETURN jsonb_build_object('ok', false, 'code', 'SEAT_LIMIT_REACHED');
    END IF;
  END IF;

  INSERT INTO public.stall_members (
    store_id, user_id, role, status, invited_by, revoked_at
  ) VALUES (
    v_store.id, p_user_id, 'co_owner', 'active', v_invite.invited_by, NULL
  )
  ON CONFLICT (store_id, user_id)
  DO UPDATE SET
    role = 'co_owner',
    status = 'active',
    invited_by = EXCLUDED.invited_by,
    revoked_at = NULL;

  UPDATE public.stall_invites
  SET accepted_at = now(), accepted_by = p_user_id
  WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'ok', true,
    'store_id', v_store.id,
    'invite_id', v_invite.id,
    'invited_by', v_invite.invited_by
  );
END;
$$;

-- Download files: these rules meant the file's folder, but an unqualified `name` inside the
-- subquery read the store's name, so no owner could ever upload, read or replace a file.
DROP POLICY IF EXISTS "Stall owners can read own digital files" ON storage.objects;
CREATE POLICY "Stall owners can read own digital files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
  bucket_id = 'stall-digital' AND (
    EXISTS (SELECT 1 FROM public.stores s
              WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  ));
DROP POLICY IF EXISTS "Stall owners can upload own digital files" ON storage.objects;
CREATE POLICY "Stall owners can upload own digital files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
  bucket_id = 'stall-digital' AND position('..' in objects.name) = 0 AND position('\' in objects.name) = 0 AND (
    EXISTS (SELECT 1 FROM public.stores s
              WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  ));
DROP POLICY IF EXISTS "Stall owners can update own digital files" ON storage.objects;
CREATE POLICY "Stall owners can update own digital files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
  bucket_id = 'stall-digital' AND (
    EXISTS (SELECT 1 FROM public.stores s
              WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  ))
  WITH CHECK (
  bucket_id = 'stall-digital' AND position('..' in objects.name) = 0 AND position('\' in objects.name) = 0 AND (
    EXISTS (SELECT 1 FROM public.stores s
              WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  ));
DROP POLICY IF EXISTS "Stall owners can delete own digital files" ON storage.objects;
CREATE POLICY "Stall owners can delete own digital files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
  bucket_id = 'stall-digital' AND (
    EXISTS (SELECT 1 FROM public.stores s
              WHERE s.id::text = (storage.foldername(objects.name))[1] AND s.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  ));

COMMIT;
