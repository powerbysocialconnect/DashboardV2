-- PixeoCommerce Stalls, Batch 3: buyer <-> seller messages, offers, email opt-outs, reports.
-- Messages live in the existing public.project_notes table (a row with stall_thread_id is a stall chat line).
-- All new tables are service-role only (RLS on, no policies): buyers have no account.

CREATE TABLE IF NOT EXISTS public.stall_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  item_title text,
  buyer_name text NOT NULL,
  buyer_email text NOT NULL CHECK (buyer_email = lower(buyer_email)),
  token_version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
-- One thread per buyer and item, and one general thread per buyer and stall. Two partial indexes, so a
-- deleted item (product_id set to NULL, item_title kept) never collides with the general thread.
CREATE UNIQUE INDEX IF NOT EXISTS stall_threads_buyer_item
  ON public.stall_threads (store_id, buyer_email, product_id) WHERE product_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS stall_threads_buyer_general
  ON public.stall_threads (store_id, buyer_email) WHERE product_id IS NULL AND item_title IS NULL;
CREATE INDEX IF NOT EXISTS stall_threads_store_recent ON public.stall_threads (store_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.stall_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.stall_threads(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  amount_pence integer NOT NULL CHECK (amount_pence > 0),
  made_by text NOT NULL CHECK (made_by IN ('buyer', 'seller')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'countered', 'reserved', 'used', 'expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  reserved_order_id text,
  reserved_at timestamptz
);
-- Only one offer can be waiting for an answer in a thread.
CREATE UNIQUE INDEX IF NOT EXISTS stall_offers_one_pending ON public.stall_offers (thread_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS stall_offers_thread ON public.stall_offers (thread_id, created_at);

ALTER TABLE public.project_notes
  ADD COLUMN IF NOT EXISTS stall_thread_id uuid REFERENCES public.stall_threads(id) ON DELETE CASCADE;
ALTER TABLE public.project_notes DROP CONSTRAINT IF EXISTS project_notes_sender_role_check;
ALTER TABLE public.project_notes ADD CONSTRAINT project_notes_sender_role_check
  CHECK (
    (stall_thread_id IS NULL AND sender_role IN ('admin', 'customer'))
    OR (stall_thread_id IS NOT NULL AND sender_role IN ('buyer', 'seller'))
  );
CREATE INDEX IF NOT EXISTS project_notes_stall_thread ON public.project_notes (stall_thread_id, created_at)
  WHERE stall_thread_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.stall_email_optouts (
  email text PRIMARY KEY CHECK (email = lower(email)),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stall_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  thread_id uuid REFERENCES public.stall_threads(id) ON DELETE SET NULL,
  reporter_role text NOT NULL CHECK (reporter_role IN ('buyer', 'seller')),
  reporter_email text,
  reason text NOT NULL CHECK (reason IN ('not_received', 'not_as_described', 'fake', 'scam', 'offensive', 'other')),
  details text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stall_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stall_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stall_email_optouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stall_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stall_threads, public.stall_offers, public.stall_email_optouts, public.stall_reports FROM anon, authenticated;
GRANT ALL ON public.stall_threads, public.stall_offers, public.stall_email_optouts, public.stall_reports TO service_role;

-- Already-created tables: let an offer be reserved while its checkout is open (B2 contract).
ALTER TABLE public.stall_offers ADD COLUMN IF NOT EXISTS reserved_order_id text;
ALTER TABLE public.stall_offers ADD COLUMN IF NOT EXISTS reserved_at timestamptz;
ALTER TABLE public.stall_offers DROP CONSTRAINT IF EXISTS stall_offers_status_check;
ALTER TABLE public.stall_offers ADD CONSTRAINT stall_offers_status_check
  CHECK (status IN ('pending', 'accepted', 'declined', 'countered', 'reserved', 'used', 'expired'));
