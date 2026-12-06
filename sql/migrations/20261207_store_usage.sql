-- Migration: 20261207_store_usage.sql
-- Purpose: Track daily storefront views/bandwidth, monthly traffic pack credits,
--          and idempotent monthly usage alert records.

CREATE TABLE IF NOT EXISTS public.store_usage_daily (
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  day date NOT NULL,
  page_views int NOT NULL DEFAULT 0,
  est_bytes bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (store_id, day)
);

ALTER TABLE public.store_usage_daily ENABLE ROW LEVEL SECURITY;

-- Service role only (no anon/authenticated policies)

CREATE TABLE IF NOT EXISTS public.store_usage_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  month date NOT NULL,
  extra_gb int NOT NULL CHECK (extra_gb > 0),
  source_addon_purchase_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS store_usage_credits_store_month_idx
  ON public.store_usage_credits (store_id, month);

ALTER TABLE public.store_usage_credits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_usage_credits_owner_select ON public.store_usage_credits;
CREATE POLICY store_usage_credits_owner_select
  ON public.store_usage_credits
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = store_usage_credits.store_id
        AND s.owner_id = auth.uid()
    )
  );

CREATE TABLE IF NOT EXISTS public.store_usage_alerts (
  idempotency_key text PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  metric text NOT NULL,
  month date NOT NULL,
  threshold int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_usage_alerts ENABLE ROW LEVEL SECURITY;

-- Service role only (no anon/authenticated policies)

CREATE OR REPLACE FUNCTION public.increment_store_usage(
  p_store_id uuid,
  p_bytes bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.store_usage_daily (store_id, day, page_views, est_bytes)
  VALUES (p_store_id, CURRENT_DATE, 1, GREATEST(0, COALESCE(p_bytes, 0)))
  ON CONFLICT (store_id, day)
  DO UPDATE SET
    page_views = public.store_usage_daily.page_views + 1,
    est_bytes = public.store_usage_daily.est_bytes + GREATEST(0, COALESCE(p_bytes, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.increment_store_usage(uuid, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.increment_store_usage(uuid, bigint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_store_usage(uuid, bigint) TO service_role;
