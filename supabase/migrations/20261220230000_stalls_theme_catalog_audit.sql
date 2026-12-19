-- PixeoCommerce Stalls, Batch 4a: audit trail for admin edits of the stall theme catalogue.
-- Needs: profiles. Logs changes to stall_theme_catalog (20261220240000_stalls_billing.sql) by theme_code only,
-- with no foreign key, so it is safe to run before that file.
-- RLS on, no policies: only the service role (our admin routes) reads or writes it.

CREATE TABLE IF NOT EXISTS public.stall_theme_catalog_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  theme_code text NOT NULL,
  admin_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('update', 'reset')),
  old_value jsonb NULL,
  new_value jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stall_theme_catalog_audit_created
  ON public.stall_theme_catalog_audit (created_at DESC);

ALTER TABLE public.stall_theme_catalog_audit ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.stall_theme_catalog_audit IS 'One row per admin change to stall_theme_catalog. Service role only.';
