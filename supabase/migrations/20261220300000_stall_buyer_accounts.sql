-- PixeoCommerce Stalls: optional buyer accounts. Additive only; guests stay NULL everywhere.
-- Buyers never read these tables directly: the server checks the signed-in user and reads with the service role.

ALTER TABLE public.stall_threads ADD COLUMN IF NOT EXISTS buyer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS buyer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS stall_threads_buyer_user ON public.stall_threads (buyer_user_id, last_message_at DESC)
  WHERE buyer_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_buyer_user ON public.orders (buyer_user_id, created_at DESC)
  WHERE buyer_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_stall_unclaimed_email ON public.orders (lower(address->>'email'))
  WHERE is_stall_order AND buyer_user_id IS NULL;

-- Proof that this account owns this email: set only after an emailed code or a verified Google email.
CREATE TABLE IF NOT EXISTS public.stall_buyer_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  proven_email text NOT NULL,
  proven_at timestamptz NOT NULL DEFAULT now(),
  -- true when the account was first made by buying, not by signing up to sell.
  created_as_buyer boolean NOT NULL DEFAULT false
);

-- Short-lived, single-use hand-off from pixeocommerce.com back to a stall on its own domain. Only hashes are stored.
CREATE TABLE IF NOT EXISTS public.stall_buyer_handoffs (
  code_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  host text NOT NULL,
  return_path text NOT NULL,
  state text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

ALTER TABLE public.stall_buyer_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stall_buyer_handoffs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stall_buyer_accounts, public.stall_buyer_handoffs FROM anon, authenticated;
GRANT ALL ON public.stall_buyer_accounts, public.stall_buyer_handoffs TO service_role;

-- A stall owner can update their own orders, so the buyer column needs its own guard.
CREATE OR REPLACE FUNCTION public.orders_buyer_user_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), current_user) IN ('anon', 'authenticated') THEN
    IF (TG_OP = 'INSERT' AND NEW.buyer_user_id IS NOT NULL)
       OR (TG_OP = 'UPDATE' AND NEW.buyer_user_id IS DISTINCT FROM OLD.buyer_user_id) THEN
      RAISE EXCEPTION 'the buyer of an order is set by the server only';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS orders_buyer_user_guard ON public.orders;
CREATE TRIGGER orders_buyer_user_guard BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_buyer_user_guard();

-- Past guest orders and chats join the account. The caller must have proven p_email first.
CREATE OR REPLACE FUNCTION public.stall_link_buyer(p_user uuid, p_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.orders SET buyer_user_id = p_user
   WHERE is_stall_order AND buyer_user_id IS NULL AND payment_status <> 'pending'
     AND lower(address->>'email') = lower(p_email);
  UPDATE public.stall_threads SET buyer_user_id = p_user
   WHERE buyer_user_id IS NULL AND lower(buyer_email) = lower(p_email);
END;
$$;
REVOKE ALL ON FUNCTION public.stall_link_buyer(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stall_link_buyer(uuid, text) TO service_role;
