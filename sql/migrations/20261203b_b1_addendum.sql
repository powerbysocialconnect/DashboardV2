-- B1 addendum (Diuse, 2026-12-03). Run in the SAME transaction right after
-- sql/migrations/20261203_domains_and_store_rls_hardening.sql.
-- Dry-run tested on lsfyeemzwegsakcosmxa inside BEGIN ... ROLLBACK (nothing saved).

-- Fix 1: other tables' public-read policies (categories, product_variants,
-- product_option_*, shipping_methods, orders, ...) look up stores.owner_id.
-- Without this grant, anon gets "permission denied for table stores" and
-- storefront categories, colour/size options and checkout shipping break.
GRANT SELECT (owner_id) ON public.stores TO anon;

-- Fix 2: owners could INSERT a new store row already marked
-- custom_domain + domain_verified = true (domain hijack). Reset protected
-- columns on insert unless service role / SQL editor / admin.
CREATE OR REPLACE FUNCTION public.protect_stores_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF auth.role() = 'service_role'
     OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN
    RETURN NEW;
  END IF;
  NEW.custom_domain := NULL;
  NEW.domain_verified := false;
  NEW.custom_storefront_url := NULL;
  NEW.stripe_account_id := NULL;
  NEW.stripe_connected := false;
  NEW.is_disabled := false;
  NEW.public_status := 'active';
  NEW.billing_status := 'active';
  NEW.deleted_snapshot := NULL;
  NEW.trashed_at := NULL; NEW.trashed_by := NULL; NEW.purge_after := NULL;
  NEW.paused_at := NULL; NEW.paused_by := NULL; NEW.pause_reason := NULL; NEW.pause_note_private := NULL;
  RETURN NEW;
END $f$;

DROP TRIGGER IF EXISTS trg_stores_protect_insert ON public.stores;
CREATE TRIGGER trg_stores_protect_insert
  BEFORE INSERT ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.protect_stores_insert();
