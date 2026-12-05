-- WS3: Storefront Password Mode & Unlock Rate Limiting
-- Idempotent migration draft. DO NOT apply to live project (lsfyeemzwegsakcosmxa) without founder approval.

-- 1. Additive columns on public.stores
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS access_mode text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS storefront_password_hash text,
  ADD COLUMN IF NOT EXISTS storefront_password_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS storefront_password_set_at timestamptz,
  ADD COLUMN IF NOT EXISTS storefront_page jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stores_access_mode_check'
      AND conrelid = 'public.stores'::regclass
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_access_mode_check
      CHECK (access_mode IN ('public', 'password'));
  END IF;
END $$;

-- 2. Rate limit & audit log table for unlock attempts (service role only; no public RLS policies)
CREATE TABLE IF NOT EXISTS public.storefront_unlock_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  ip_hash text NOT NULL,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS storefront_unlock_attempts_store_ip_created_idx
  ON public.storefront_unlock_attempts (store_id, ip_hash, created_at DESC);

ALTER TABLE public.storefront_unlock_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.storefront_unlock_attempts FROM anon, authenticated;
GRANT ALL ON TABLE public.storefront_unlock_attempts TO service_role;
