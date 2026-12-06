-- Migration: 20261207_gate_hosted_site_paused_at.sql
-- Purpose: Expose stores.hosted_site_paused_at from resolve_store_gate(p_host)
--          so subdomain redirects pause when a hosted Vercel site is taken offline.

DROP FUNCTION IF EXISTS public.resolve_store_gate(text);

CREATE FUNCTION public.resolve_store_gate(p_host text)
RETURNS TABLE(
  store_id uuid,
  subdomain text,
  effective_state text,
  public_notice_copy text,
  name text,
  logo_url text,
  primary_domain text,
  storefront_password_version integer,
  custom_storefront_url text,
  hosted_site_paused_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) AS effective_state,
    CASE
      WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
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
    ) AS primary_domain,
    s.storefront_password_version,
    s.custom_storefront_url,
    s.hosted_site_paused_at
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
        public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) AS effective_state,
        CASE
          WHEN public.store_effective_state(s.public_status, s.billing_status, s.is_disabled, s.access_mode) IN ('paused_full', 'paused_checkout') THEN s.public_notice_copy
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
        ) AS primary_domain,
        s.storefront_password_version,
        s.custom_storefront_url,
        s.hosted_site_paused_at
      FROM public.stores s
      WHERE s.subdomain = v_sub
      LIMIT 1;
    END IF;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_store_gate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_store_gate(text) TO anon, authenticated, service_role;
