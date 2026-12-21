-- PixeoCommerce Stalls — Custom Stall Request Form & Admin Inbox
-- Local/TEST migration only; never applied to live without founder approval.

CREATE TABLE IF NOT EXISTS public.stall_custom_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_email text NOT NULL CHECK (position('@' in contact_email) > 1),
  summary text NOT NULL CHECK (char_length(summary) BETWEEN 10 AND 2000),
  budget_range text NOT NULL CHECK (char_length(budget_range) BETWEEN 1 AND 80),
  deadline text CHECK (deadline IS NULL OR char_length(deadline) <= 120),
  reference_urls text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewing', 'quoted', 'closed')),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stall_custom_requests_store_created
  ON public.stall_custom_requests (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stall_custom_requests_status_created
  ON public.stall_custom_requests (status, created_at DESC);

ALTER TABLE public.stall_custom_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Stall owners and admins read custom stall requests" ON public.stall_custom_requests;
CREATE POLICY "Stall owners and admins read custom stall requests"
  ON public.stall_custom_requests
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = stall_custom_requests.store_id
        AND s.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

GRANT SELECT ON TABLE public.stall_custom_requests TO authenticated;
GRANT ALL ON TABLE public.stall_custom_requests TO service_role;
