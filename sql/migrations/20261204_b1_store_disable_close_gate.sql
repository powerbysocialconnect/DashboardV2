-- B1: Store Disabled / Closed / Deleted / Unpaid — effective state, gate RPC, and RLS hardening
-- Idempotent migration. Dry-run in BEGIN ... ROLLBACK before applying.

-- 1. Additive columns on public.stores
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS disabled_reason text,
  ADD COLUMN IF NOT EXISTS disabled_note_private text,
  ADD COLUMN IF NOT EXISTS disabled_at timestamptz,
  ADD COLUMN IF NOT EXISTS disabled_by uuid,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stores_disabled_reason_check'
      AND conrelid = 'public.stores'::regclass
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_disabled_reason_check
      CHECK (disabled_reason IS NULL OR disabled_reason IN ('admin', 'policy', 'fraud', 'owner_request', 'unpaid'));
  END IF;
END $$;

-- 2. Single source of truth for effective store state (takes only status columns, never whole row)
CREATE OR REPLACE FUNCTION public.store_effective_state(
  p_public_status text,
  p_billing_status text,
  p_is_disabled boolean
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_public_status = 'trashed' THEN 'trashed'
    WHEN p_billing_status = 'suspended' THEN 'suspended_unpaid'
    WHEN p_is_disabled = true THEN 'disabled'
    WHEN p_public_status = 'paused_full' THEN 'paused_full'
    WHEN p_public_status = 'paused_checkout' THEN 'paused_checkout'
    ELSE 'active'
  END;
$$;

GRANT EXECUTE ON FUNCTION public.store_effective_state(text, text, boolean) TO anon, authenticated, service_role;

-- Security-definer helper for RLS policies so anon never needs SELECT on private/billing columns of stores
CREATE OR REPLACE FUNCTION public.is_store_publicly_accessible(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = p_store_id
      AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled) IN ('active', 'paused_checkout')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_store_publicly_accessible(uuid) TO anon, authenticated, service_role;

-- 3. Update resolve_store_host to use store_effective_state
CREATE OR REPLACE FUNCTION public.resolve_store_host(p_host text)
RETURNS TABLE(store_id uuid, subdomain text, public_status text, primary_domain text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_host text;
  v_sub text;
BEGIN
  v_host := lower(trim(trailing '.' from split_part(coalesce(p_host, ''), ':', 1)));
  IF v_host = '' THEN
    RETURN;
  END IF;

  -- 1. Verified custom domain match
  RETURN QUERY
  SELECT
    s.id AS store_id,
    s.subdomain,
    s.public_status,
    COALESCE(
      (
        SELECT pd.domain
        FROM public.store_domains pd
        WHERE pd.store_id = s.id
          AND pd.is_primary = true
          AND pd.verification_status = 'verified'
        LIMIT 1
      ),
      NULL
    ) AS primary_domain
  FROM public.store_domains sd
  JOIN public.stores s ON s.id = sd.store_id
  WHERE lower(sd.domain) = v_host
    AND sd.verification_status = 'verified'
    AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled) IN ('active', 'paused_checkout')
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  -- 2. Subdomain match (*.pixeocommerce.com, *.localhost, *.local)
  IF v_host LIKE '%.pixeocommerce.com' OR v_host LIKE '%.localhost' OR v_host LIKE '%.local' THEN
    v_sub := split_part(v_host, '.', 1);
    IF v_sub <> '' AND v_sub NOT IN ('www', 'admin', 'dashboard', 'api', 'app') THEN
      RETURN QUERY
      SELECT
        s.id AS store_id,
        s.subdomain,
        s.public_status,
        (
          SELECT pd.domain
          FROM public.store_domains pd
          WHERE pd.store_id = s.id
            AND pd.is_primary = true
            AND pd.verification_status = 'verified'
          LIMIT 1
        ) AS primary_domain
      FROM public.stores s
      WHERE s.subdomain = v_sub
        AND public.store_effective_state(s.public_status, s.billing_status, s.is_disabled) IN ('active', 'paused_checkout')
      LIMIT 1;
    END IF;
  END IF;
END;
$$;

-- 4. New resolve_store_gate RPC: resolves any state (for proxy gating) without leaking private fields
CREATE OR REPLACE FUNCTION public.resolve_store_gate(p_host text)
RETURNS TABLE(
  store_id uuid,
  subdomain text,
  effective_state text,
  public_notice_copy text,
  name text,
  logo_url text,
  primary_domain text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_host text;
  v_sub text;
BEGIN
  v_host := lower(trim(trailing '.' from split_part(coalesce(p_host, ''), ':', 1)));
  IF v_host = '' THEN
    RETURN;
  END IF;

  -- 1. Verified custom domain match
  RETURN QUERY
  SELECT
    s.id AS store_id,
    s.subdomain,
    public.store_effective_state(s.public_status, s.billing_status, s.is_disabled) AS effective_state,
    CASE
      WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
      ELSE NULL
    END AS public_notice_copy,
    s.name,
    s.logo_url,
    COALESCE(
      (
        SELECT pd.domain
        FROM public.store_domains pd
        WHERE pd.store_id = s.id
          AND pd.is_primary = true
          AND pd.verification_status = 'verified'
        LIMIT 1
      ),
      NULL
    ) AS primary_domain
  FROM public.store_domains sd
  JOIN public.stores s ON s.id = sd.store_id
  WHERE lower(sd.domain) = v_host
    AND sd.verification_status = 'verified'
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  -- 2. Subdomain match (*.pixeocommerce.com, *.localhost, *.local)
  IF v_host LIKE '%.pixeocommerce.com' OR v_host LIKE '%.localhost' OR v_host LIKE '%.local' THEN
    v_sub := split_part(v_host, '.', 1);
    IF v_sub <> '' AND v_sub NOT IN ('www', 'admin', 'dashboard', 'api', 'app') THEN
      RETURN QUERY
      SELECT
        s.id AS store_id,
        s.subdomain,
        public.store_effective_state(s.public_status, s.billing_status, s.is_disabled) AS effective_state,
        CASE
          WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
          ELSE NULL
        END AS public_notice_copy,
        s.name,
        s.logo_url,
        (
          SELECT pd.domain
          FROM public.store_domains pd
          WHERE pd.store_id = s.id
            AND pd.is_primary = true
            AND pd.verification_status = 'verified'
          LIMIT 1
        ) AS primary_domain
      FROM public.stores s
      WHERE s.subdomain = v_sub
      LIMIT 1;
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_store_gate(text) TO anon, authenticated, service_role;

-- 5. Tighten public SELECT RLS policies to active / paused_checkout only
DROP POLICY IF EXISTS "Public can view active stores" ON public.stores;
CREATE POLICY "Public can view active stores" ON public.stores
  FOR SELECT TO public
  USING (public.is_store_publicly_accessible(id));

DROP POLICY IF EXISTS "Public can read products" ON public.products;
CREATE POLICY "Public can read products" ON public.products
  FOR SELECT TO public
  USING (public.is_store_publicly_accessible(store_id));

DROP POLICY IF EXISTS "variants_public_read" ON public.product_variants;
CREATE POLICY "variants_public_read" ON public.product_variants
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_variants.product_id
        AND public.is_store_publicly_accessible(p.store_id)
    )
  );

DROP POLICY IF EXISTS "option_groups_public_read" ON public.product_option_groups;
CREATE POLICY "option_groups_public_read" ON public.product_option_groups
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_option_groups.product_id
        AND public.is_store_publicly_accessible(p.store_id)
    )
  );

DROP POLICY IF EXISTS "option_values_public_read" ON public.product_option_values;
CREATE POLICY "option_values_public_read" ON public.product_option_values
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.product_option_groups og
      JOIN public.products p ON og.product_id = p.id
      WHERE og.id = product_option_values.option_group_id
        AND public.is_store_publicly_accessible(p.store_id)
    )
  );

DROP POLICY IF EXISTS "categories_public_read_v3" ON public.categories;
CREATE POLICY "categories_public_read_v3" ON public.categories
  FOR SELECT TO anon, authenticated
  USING (public.is_store_publicly_accessible(store_id));

DROP POLICY IF EXISTS "product_categories_public_read" ON public.product_categories;
CREATE POLICY "product_categories_public_read" ON public.product_categories
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.products p
      WHERE p.id = product_categories.product_id
        AND public.is_store_publicly_accessible(p.store_id)
    )
  );

DROP POLICY IF EXISTS "public_read_published_store_pages" ON public.store_pages;
CREATE POLICY "public_read_published_store_pages" ON public.store_pages
  FOR SELECT TO public
  USING (is_published = true AND public.is_store_publicly_accessible(store_id));

DROP POLICY IF EXISTS "shipping_methods_public_read" ON public.shipping_methods;
CREATE POLICY "shipping_methods_public_read" ON public.shipping_methods
  FOR SELECT TO public
  USING (active = true AND public.is_store_publicly_accessible(store_id));

-- 6. Extend protect_stores_columns & protect_stores_insert triggers with new protected fields
CREATE OR REPLACE FUNCTION public.protect_stores_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_is_admin boolean := false;
BEGIN
  IF auth.role() = 'service_role'
     OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_admin = true
    ) INTO v_is_admin;

    IF v_is_admin THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Cannot modify protected store column: owner_id';
  END IF;
  IF NEW.subdomain IS DISTINCT FROM OLD.subdomain THEN
    RAISE EXCEPTION 'Cannot modify protected store column: subdomain';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Cannot modify protected store column: status';
  END IF;
  IF NEW.is_disabled IS DISTINCT FROM OLD.is_disabled THEN
    RAISE EXCEPTION 'Cannot modify protected store column: is_disabled';
  END IF;
  IF NEW.public_status IS DISTINCT FROM OLD.public_status THEN
    RAISE EXCEPTION 'Cannot modify protected store column: public_status';
  END IF;
  IF NEW.billing_status IS DISTINCT FROM OLD.billing_status THEN
    RAISE EXCEPTION 'Cannot modify protected store column: billing_status';
  END IF;
  IF NEW.grace_ends_at IS DISTINCT FROM OLD.grace_ends_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: grace_ends_at';
  END IF;
  IF NEW.suspended_at IS DISTINCT FROM OLD.suspended_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: suspended_at';
  END IF;
  IF NEW.disabled_reason IS DISTINCT FROM OLD.disabled_reason THEN
    RAISE EXCEPTION 'Cannot modify protected store column: disabled_reason';
  END IF;
  IF NEW.disabled_note_private IS DISTINCT FROM OLD.disabled_note_private THEN
    RAISE EXCEPTION 'Cannot modify protected store column: disabled_note_private';
  END IF;
  IF NEW.disabled_at IS DISTINCT FROM OLD.disabled_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: disabled_at';
  END IF;
  IF NEW.disabled_by IS DISTINCT FROM OLD.disabled_by THEN
    RAISE EXCEPTION 'Cannot modify protected store column: disabled_by';
  END IF;
  IF NEW.current_plan_name IS DISTINCT FROM OLD.current_plan_name THEN
    RAISE EXCEPTION 'Cannot modify protected store column: current_plan_name';
  END IF;
  IF NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: trial_ends_at';
  END IF;
  IF NEW.stripe_account_id IS DISTINCT FROM OLD.stripe_account_id THEN
    RAISE EXCEPTION 'Cannot modify protected store column: stripe_account_id';
  END IF;
  IF NEW.stripe_connected IS DISTINCT FROM OLD.stripe_connected THEN
    RAISE EXCEPTION 'Cannot modify protected store column: stripe_connected';
  END IF;
  IF NEW.stripe_profile_billing_disabled IS DISTINCT FROM OLD.stripe_profile_billing_disabled THEN
    RAISE EXCEPTION 'Cannot modify protected store column: stripe_profile_billing_disabled';
  END IF;
  IF NEW.custom_domain IS DISTINCT FROM OLD.custom_domain THEN
    RAISE EXCEPTION 'Cannot modify protected store column: custom_domain';
  END IF;
  IF NEW.domain_verified IS DISTINCT FROM OLD.domain_verified THEN
    RAISE EXCEPTION 'Cannot modify protected store column: domain_verified';
  END IF;
  IF NEW.custom_storefront_url IS DISTINCT FROM OLD.custom_storefront_url THEN
    RAISE EXCEPTION 'Cannot modify protected store column: custom_storefront_url';
  END IF;
  IF NEW.pause_reason IS DISTINCT FROM OLD.pause_reason THEN
    RAISE EXCEPTION 'Cannot modify protected store column: pause_reason';
  END IF;
  IF NEW.pause_note_private IS DISTINCT FROM OLD.pause_note_private THEN
    RAISE EXCEPTION 'Cannot modify protected store column: pause_note_private';
  END IF;
  IF NEW.public_notice_copy IS DISTINCT FROM OLD.public_notice_copy THEN
    RAISE EXCEPTION 'Cannot modify protected store column: public_notice_copy';
  END IF;
  IF NEW.paused_at IS DISTINCT FROM OLD.paused_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: paused_at';
  END IF;
  IF NEW.paused_by IS DISTINCT FROM OLD.paused_by THEN
    RAISE EXCEPTION 'Cannot modify protected store column: paused_by';
  END IF;
  IF NEW.scheduled_resume_at IS DISTINCT FROM OLD.scheduled_resume_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: scheduled_resume_at';
  END IF;
  IF NEW.trashed_at IS DISTINCT FROM OLD.trashed_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: trashed_at';
  END IF;
  IF NEW.trashed_by IS DISTINCT FROM OLD.trashed_by THEN
    RAISE EXCEPTION 'Cannot modify protected store column: trashed_by';
  END IF;
  IF NEW.purge_after IS DISTINCT FROM OLD.purge_after THEN
    RAISE EXCEPTION 'Cannot modify protected store column: purge_after';
  END IF;
  IF NEW.deleted_snapshot IS DISTINCT FROM OLD.deleted_snapshot THEN
    RAISE EXCEPTION 'Cannot modify protected store column: deleted_snapshot';
  END IF;
  IF NEW.launched_at IS DISTINCT FROM OLD.launched_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: launched_at';
  END IF;
  IF NEW.published_at IS DISTINCT FROM OLD.published_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: published_at';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.protect_stores_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  NEW.suspended_at := NULL;
  NEW.disabled_reason := NULL;
  NEW.disabled_note_private := NULL;
  NEW.disabled_at := NULL;
  NEW.disabled_by := NULL;
  NEW.deleted_snapshot := NULL;
  NEW.trashed_at := NULL; NEW.trashed_by := NULL; NEW.purge_after := NULL;
  NEW.paused_at := NULL; NEW.paused_by := NULL; NEW.pause_reason := NULL; NEW.pause_note_private := NULL;
  RETURN NEW;
END
$function$;


-- 7. (Diuse addendum) Admin control of separately hosted websites (legacy Vercel projects such as ldnshades)
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS hosted_vercel_project_id text,
  ADD COLUMN IF NOT EXISTS hosted_site_paused_at timestamptz;

-- 8. (Diuse addendum) variant options were still on the old status rule
DROP POLICY IF EXISTS "variant_options_public_read" ON public.product_variant_options;
CREATE POLICY "variant_options_public_read" ON public.product_variant_options
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.product_variants v
      JOIN public.products p ON p.id = v.product_id
      WHERE v.id = product_variant_options.variant_id
        AND public.is_store_publicly_accessible(p.store_id)
    )
  );

-- 9. (Diuse addendum) protect the new hosted-site columns from owner edits and inserts
CREATE OR REPLACE FUNCTION public.protect_stores_hosted_site()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() = 'service_role'
     OR (auth.role() IS NULL AND auth.uid() IS NULL AND session_user IN ('postgres','supabase_admin'))
     OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.hosted_vercel_project_id := NULL;
    NEW.hosted_site_paused_at := NULL;
    RETURN NEW;
  END IF;
  IF NEW.hosted_vercel_project_id IS DISTINCT FROM OLD.hosted_vercel_project_id THEN
    RAISE EXCEPTION 'Cannot modify protected store column: hosted_vercel_project_id';
  END IF;
  IF NEW.hosted_site_paused_at IS DISTINCT FROM OLD.hosted_site_paused_at THEN
    RAISE EXCEPTION 'Cannot modify protected store column: hosted_site_paused_at';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS protect_stores_hosted_site ON public.stores;
CREATE TRIGGER protect_stores_hosted_site
  BEFORE INSERT OR UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.protect_stores_hosted_site();
