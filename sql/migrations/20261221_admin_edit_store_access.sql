-- Migration: 20261221_admin_edit_store_access.sql
-- Purpose: admin "Edit this store". A platform admin (public.is_admin()) opens a client's
--          owner dashboard from /admin/stores/[id]. Pages, menus, design, theme, branding,
--          settings and domain already work through server APIs and existing admin policies.
--          These screens read and write straight from the browser and were owner-only:
--            products, categories, discounts, attributes, modifiers, shipping, pickup points.
--          This adds ADMIN-ONLY policies next to the owner policies (owners are unchanged),
--          read-only admin access to orders and the theme config, and one History line per
--          kind of admin save (store_admin_actions, shown in the admin store History tab).
--
-- Plan limits stay: the products insert trigger (enforce_store_product_quota) still runs.
-- Orders stay read-only for admins: refunds and cancels go through owner-only APIs (Stripe).
-- Every table is guarded with to_regclass, so a missing table is skipped, not an error.
--
-- Rollback:
--   DO $$ DECLARE t text; BEGIN
--     FOREACH t IN ARRAY ARRAY['products','product_categories','discounts','store_attributes',
--       'store_attribute_values','product_modifiers','shipping_profiles','shipping_zones',
--       'shipping_rates','parcel_presets','pickup_locations','store_onboarding_tasks',
--       'orders','order_items','store_theme_configs'] LOOP
--       IF to_regclass('public.' || t) IS NOT NULL THEN
--         EXECUTE format('DROP POLICY IF EXISTS admin_edit_store_all ON public.%I', t);
--         EXECUTE format('DROP POLICY IF EXISTS admin_edit_store_read ON public.%I', t);
--         EXECUTE format('DROP TRIGGER IF EXISTS log_admin_client_edit ON public.%I', t);
--       END IF;
--     END LOOP;
--     DROP TRIGGER IF EXISTS log_admin_client_edit ON public.stores;
--     DROP TRIGGER IF EXISTS log_admin_client_edit ON public.store_product_tabs;
--     DROP TRIGGER IF EXISTS log_admin_client_edit ON public.categories;
--   END $$;
--   DROP FUNCTION IF EXISTS public.log_admin_client_edit();

BEGIN;

-- 1. Admins may read and write these store tables (owners keep their own policies).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'products', 'product_categories', 'discounts', 'store_attributes', 'store_attribute_values',
    'product_modifiers', 'shipping_profiles', 'shipping_zones', 'shipping_rates',
    'parcel_presets', 'pickup_locations', 'store_onboarding_tasks'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS admin_edit_store_all ON public.%I', t);
      EXECUTE format(
        'CREATE POLICY admin_edit_store_all ON public.%I FOR ALL TO authenticated '
        'USING (public.is_admin()) WITH CHECK (public.is_admin())', t);
    END IF;
  END LOOP;
END $$;

-- 2. Admins may read (not change) these.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['orders', 'order_items', 'store_theme_configs'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS admin_edit_store_read ON public.%I', t);
      EXECUTE format(
        'CREATE POLICY admin_edit_store_read ON public.%I FOR SELECT TO authenticated '
        'USING (public.is_admin())', t);
    END IF;
  END LOOP;
END $$;

-- 3. History: one line when an admin changes a client's store from the browser.
--    Server API saves run with the service role (auth.uid() is null) and log themselves,
--    so they are skipped here. Repeat saves of the same table within 10 minutes share a line.
CREATE OR REPLACE FUNCTION public.log_admin_client_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_row jsonb;
  v_store uuid;
  v_owner uuid;
  v_what text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RETURN NULL;
  END IF;

  v_row := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  -- Some rows have no store_id of their own, so their store comes from the parent row.
  -- When a parent was just deleted too, nothing is found and only the parent's line is kept.
  CASE TG_TABLE_NAME
    WHEN 'stores' THEN
      v_store := (v_row ->> 'id')::uuid;
    WHEN 'product_categories', 'product_modifiers' THEN
      SELECT p.store_id INTO v_store FROM public.products p WHERE p.id = (v_row ->> 'product_id')::uuid;
    WHEN 'store_attribute_values' THEN
      SELECT a.store_id INTO v_store FROM public.store_attributes a WHERE a.id = (v_row ->> 'attribute_id')::uuid;
    WHEN 'shipping_zones' THEN
      SELECT sp.store_id INTO v_store FROM public.shipping_profiles sp WHERE sp.id = (v_row ->> 'profile_id')::uuid;
    WHEN 'shipping_rates' THEN
      SELECT sp.store_id INTO v_store
      FROM public.shipping_zones z JOIN public.shipping_profiles sp ON sp.id = z.profile_id
      WHERE z.id = (v_row ->> 'zone_id')::uuid;
    ELSE
      v_store := (v_row ->> 'store_id')::uuid;
  END CASE;
  IF v_store IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT s.owner_id INTO v_owner FROM public.stores s WHERE s.id = v_store;
  IF v_owner IS NULL OR v_owner = v_uid THEN
    RETURN NULL;
  END IF;

  v_what := initcap(replace(TG_TABLE_NAME, '_', ' ')) || ': ' ||
            CASE TG_OP WHEN 'INSERT' THEN 'added' WHEN 'DELETE' THEN 'removed' ELSE 'changed' END;

  IF EXISTS (
    SELECT 1 FROM public.store_admin_actions a
    WHERE a.store_id = v_store
      AND a.admin_user_id = v_uid
      AND a.action_type = 'admin_edit'
      AND a.action_details ->> 'what' = v_what
      AND a.created_at > now() - interval '10 minutes'
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.store_admin_actions (store_id, action_type, action_details, admin_user_id)
  VALUES (v_store, 'admin_edit', jsonb_build_object('what', v_what, 'area', TG_TABLE_NAME), v_uid);
  RETURN NULL;
END;
$function$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'stores', 'store_product_tabs', 'categories', 'products', 'product_categories', 'discounts',
    'store_attributes', 'store_attribute_values', 'product_modifiers', 'shipping_profiles',
    'shipping_zones', 'shipping_rates', 'parcel_presets', 'pickup_locations'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS log_admin_client_edit ON public.%I', t);
      EXECUTE format(
        'CREATE TRIGGER log_admin_client_edit AFTER INSERT OR UPDATE OR DELETE ON public.%I '
        'FOR EACH ROW EXECUTE FUNCTION public.log_admin_client_edit()', t);
    END IF;
  END LOOP;
END $$;

COMMIT;
