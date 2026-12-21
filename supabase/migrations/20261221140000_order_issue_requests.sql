-- PixeoCommerce: refund / issue requests with photo evidence, shared by Stalls and Stores.
-- Local/TEST migration only; never applied to live without founder approval.
-- Apply before deploying the code that uses it: payouts, refunds and webhooks read the new orders columns.
-- Needs: 20261219180000_stalls_foundation.sql
-- Needs: 20261220010000_stalls_money.sql
-- Needs: 20261220020000_stalls_money_hardening.sql
-- Needs: 20261220030000_stalls_money_review_fixes.sql
-- Needs: 20261220100000_stalls_messages.sql
-- Needs: 20261220300000_stall_buyer_accounts.sql
--
-- Browsers never touch these tables or the bucket. Every read and write goes through the server, which
-- checks the person first (signed in, or holding the order's private link), so RLS is on with no policies (deny everything) for anon/authenticated.

-- 1. Platform rules, changeable without a deploy.
CREATE TABLE IF NOT EXISTS public.order_issue_policy (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- A change of mind. UK and EU law: at least 14 days when a business sells online. Private sellers: none.
  trader_return_days integer NOT NULL DEFAULT 14 CHECK (trader_return_days BETWEEN 14 AND 180),
  store_return_days integer NOT NULL DEFAULT 14 CHECK (store_return_days BETWEEN 14 AND 60),
  -- Added to the dispatch date when no delivery date is known.
  delivery_allowance_days integer NOT NULL DEFAULT 7 CHECK (delivery_allowance_days BETWEEN 0 AND 60),
  -- Every other reason (missing, damaged, wrong), whoever sold it. Nothing a seller sets changes this.
  problem_window_days integer NOT NULL DEFAULT 30 CHECK (problem_window_days BETWEEN 1 AND 180),
  -- For an order that was never marked as sent or delivered: counted from the order date.
  max_age_days integer NOT NULL DEFAULT 120 CHECK (max_age_days BETWEEN 14 AND 365),
  seller_response_hours integer NOT NULL DEFAULT 48 CHECK (seller_response_hours BETWEEN 1 AND 336),
  -- After a no, how long the buyer can ask PixeoCommerce to look. A stall's payout stays frozen for this time.
  stall_escalation_hours integer NOT NULL DEFAULT 48 CHECK (stall_escalation_hours BETWEEN 1 AND 336),
  store_escalation_days integer NOT NULL DEFAULT 7 CHECK (store_escalation_days BETWEEN 1 AND 60),
  -- Longer than the 120 days a buyer usually has to dispute a card payment with the bank.
  evidence_retention_days integer NOT NULL DEFAULT 150 CHECK (evidence_retention_days BETWEEN 1 AND 730),
  max_photos integer NOT NULL DEFAULT 5 CHECK (max_photos BETWEEN 1 AND 10),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
INSERT INTO public.order_issue_policy (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- How long a Store takes back things the buyer no longer wants. Never affects problems with an order.
-- For a private stall seller, who does not have to take them back, a row means they offer it.
CREATE TABLE IF NOT EXISTS public.store_issue_settings (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  return_days integer NOT NULL CHECK (return_days IN (14, 28, 30, 60)),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

-- 2. Requests.
CREATE TABLE IF NOT EXISTS public.order_issue_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  buyer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_stall boolean NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN
    ('requested', 'under_review', 'escalated', 'approved', 'rejected', 'refunded', 'cancelled')),
  reason text NOT NULL CHECK (reason IN
    ('not_received', 'damaged', 'wrong_item', 'not_as_described', 'missing_parts', 'changed_mind', 'other')),
  description text NOT NULL CHECK (char_length(description) BETWEEN 10 AND 2000),
  -- What the buyer picked, rebuilt from the order by the server: [{index,name,quantity,valueMinor}]. NULL = whole order.
  items jsonb,
  requested_minor integer NOT NULL CHECK (requested_minor > 0),
  currency text NOT NULL,
  respond_by timestamptz NOT NULL,
  escalate_until timestamptz,
  escalated_at timestamptz,
  -- true once nobody can reopen it.
  final boolean NOT NULL DEFAULT false,
  decided_role text CHECK (decided_role IN ('seller', 'admin')),
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  -- Refund in progress or done.
  refund_full boolean,
  refund_minor integer CHECK (refund_minor > 0),
  seller_deduction_minor integer CHECK (seller_deduction_minor >= 0),
  refund_attempt integer NOT NULL DEFAULT 0,
  refund_error text,
  stripe_refund_id text,
  stripe_transfer_reversal_id text,
  -- This request froze the payout, so closing it may put the payout back on hold.
  froze_payout boolean NOT NULL DEFAULT false,
  resolved_at timestamptz,
  evidence_purged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS order_issue_one_open ON public.order_issue_requests (order_id)
  WHERE status IN ('requested', 'under_review', 'escalated', 'approved');
CREATE INDEX IF NOT EXISTS order_issue_order ON public.order_issue_requests (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_issue_store ON public.order_issue_requests (store_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS order_issue_buyer ON public.order_issue_requests (buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_issue_status ON public.order_issue_requests (status, updated_at);

-- 3. Photos. The row is written before the file, so a file is never without a record. When an order or
-- stall is deleted the row stays with no request, and the daily job still deletes the file.
CREATE TABLE IF NOT EXISTS public.order_issue_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES public.order_issue_requests(id) ON DELETE SET NULL,
  path text NOT NULL UNIQUE,
  mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  bytes integer NOT NULL CHECK (bytes > 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_issue_photos_request ON public.order_issue_photos (request_id, created_at);

-- 4. Audit trail: the server can add lines but never change or remove them.
CREATE TABLE IF NOT EXISTS public.order_issue_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.order_issue_requests(id) ON DELETE CASCADE,
  actor_role text NOT NULL CHECK (actor_role IN ('buyer', 'seller', 'co_owner', 'admin', 'system')),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL,
  from_status text,
  to_status text,
  note text CHECK (char_length(note) <= 2000),
  -- Who may read the line: everyone on the request, the seller side and admins, or admins only.
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'seller', 'admin')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS order_issue_events_request ON public.order_issue_events (request_id, created_at);

ALTER TABLE public.order_issue_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_issue_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_issue_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_issue_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_issue_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_issue_policy, public.store_issue_settings, public.order_issue_requests,
  public.order_issue_photos, public.order_issue_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.order_issue_policy, public.store_issue_settings TO service_role;
GRANT DELETE ON public.store_issue_settings TO service_role;
-- Status and money on a request change only inside the functions below.
GRANT SELECT ON public.order_issue_requests TO service_role;
GRANT UPDATE (stripe_transfer_reversal_id, refund_error, evidence_purged_at, updated_at)
  ON public.order_issue_requests TO service_role;
GRANT SELECT, UPDATE, DELETE ON public.order_issue_photos TO service_role;
GRANT SELECT, INSERT ON public.order_issue_events TO service_role;

-- 5. Money already given back through requests. Lets a payout go out for the rest of the order.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS issue_refunded_minor integer NOT NULL DEFAULT 0 CHECK (issue_refunded_minor >= 0),
  ADD COLUMN IF NOT EXISTS issue_seller_deduction_minor integer NOT NULL DEFAULT 0 CHECK (issue_seller_deduction_minor >= 0),
  -- A seller who changes between private and business later does not change the rights a buyer already has.
  -- Empty on orders made before this, which use the seller's current type.
  ADD COLUMN IF NOT EXISTS seller_type_at_purchase text CHECK (seller_type_at_purchase IN ('private', 'trader')),
  -- Days for a change of mind, as promised when the order was made. 0 = not offered. Empty on older orders.
  ADD COLUMN IF NOT EXISTS return_days_at_purchase integer CHECK (return_days_at_purchase >= 0);

-- Kept on every new order, however it is created, so a later change of settings does not break the promise.
CREATE OR REPLACE FUNCTION public.order_issue_return_days() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  SELECT CASE
      WHEN NOT coalesce(NEW.is_stall_order, false) THEN greatest(p.store_return_days, coalesce(s.return_days, 0))
      WHEN coalesce(NEW.seller_type_at_purchase, st.seller_type) = 'trader' THEN p.trader_return_days
      ELSE coalesce(s.return_days, 0) END
    INTO NEW.return_days_at_purchase
    FROM public.order_issue_policy p
    LEFT JOIN public.stores st ON st.id = NEW.store_id
    LEFT JOIN public.store_issue_settings s ON s.store_id = NEW.store_id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS order_issue_return_days ON public.orders;
CREATE TRIGGER order_issue_return_days BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.order_issue_return_days();

-- 6. Private bucket. No storage.objects policy exists for it, so only the server can read or write.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('order-issue-evidence', 'order-issue-evidence', false, 4194304, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 7. Put a payout back on hold: only one this request froze, still marked as ours, with nothing else wrong.
CREATE OR REPLACE FUNCTION public.order_issue_unfreeze(p_order uuid, p_request uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.orders o SET
      payout_status = 'held',
      problem_reported_at = NULL,
      problem_reason = NULL,
      updated_at = now()
    FROM public.order_issue_requests r
   WHERE o.id = p_order AND r.id = p_request AND r.order_id = o.id AND r.froze_payout
     AND o.is_stall_order AND o.payout_status = 'frozen'
     AND o.problem_reason = 'Refund request:' || p_request::text
     AND o.withdrawal_requested_at IS NULL;
END $$;

-- 8. Open a request. The server has already checked the time window and worked out the amount.
-- p_by_link: the server checked the order's private link instead of a sign-in, so there may be no p_buyer. The
-- request still belongs to the account the order is saved to, if any.
CREATE OR REPLACE FUNCTION public.order_issue_open(
  p_order uuid, p_buyer uuid, p_reason text, p_description text, p_items jsonb, p_requested_minor integer,
  p_by_link boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  o public.orders;
  p public.order_issue_policy;
  v_id uuid;
  v_froze boolean;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND OR (p_by_link IS NOT TRUE AND (p_buyer IS NULL OR o.buyer_user_id IS DISTINCT FROM p_buyer)) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  IF o.payment_status NOT IN ('paid', 'partially_refunded') OR o.status IN ('refunded', 'cancelled', 'expired') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_paid');
  END IF;
  IF o.payout_status = 'disputed' THEN RETURN jsonb_build_object('ok', false, 'code', 'disputed'); END IF;
  IF o.withdrawal_status IN ('requested', 'approved') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'withdrawal');
  END IF;
  IF EXISTS (SELECT 1 FROM public.order_issue_requests r WHERE r.order_id = o.id
             AND r.status IN ('requested', 'under_review', 'escalated', 'approved')) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'already_open');
  END IF;
  -- A final "no" from PixeoCommerce, or three earlier tries, ends it. Otherwise a buyer could freeze a payout forever.
  IF EXISTS (SELECT 1 FROM public.order_issue_requests r WHERE r.order_id = o.id AND r.status = 'rejected'
             AND r.decided_role = 'admin')
     OR (SELECT count(*) FROM public.order_issue_requests r WHERE r.order_id = o.id) >= 3 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'closed');
  END IF;
  IF EXISTS (SELECT 1 FROM public.order_issue_requests r WHERE r.order_id = o.id AND r.status = 'rejected'
             AND NOT r.final) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'escalate_instead');
  END IF;
  IF p_requested_minor IS NULL OR p_requested_minor <= 0
     OR p_requested_minor > round(o.total * 100) - round(coalesce(o.refunded_amount, 0) * 100) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'amount');
  END IF;

  SELECT * INTO STRICT p FROM public.order_issue_policy WHERE id;
  v_froze := coalesce(o.is_stall_order AND o.payout_status = 'held', false);
  INSERT INTO public.order_issue_requests
      (order_id, store_id, buyer_user_id, is_stall, reason, description, items, requested_minor, currency, respond_by, froze_payout)
    VALUES (o.id, o.store_id, o.buyer_user_id, o.is_stall_order, p_reason, p_description, p_items, p_requested_minor,
      upper(coalesce(o.currency, 'GBP')), now() + make_interval(hours => p.seller_response_hours), v_froze)
    RETURNING id INTO v_id;
  IF v_froze THEN
    UPDATE public.orders SET payout_status = 'frozen', problem_reported_at = now(),
      problem_reason = 'Refund request:' || v_id::text, updated_at = now() WHERE id = o.id;
  END IF;
  INSERT INTO public.order_issue_events (request_id, actor_role, actor_user_id, kind, to_status)
    VALUES (v_id, 'buyer', p_buyer, 'opened', 'requested');
  RETURN jsonb_build_object('ok', true, 'id', v_id);
END $$;

-- 9. Every status change that does not move money.
CREATE OR REPLACE FUNCTION public.order_issue_transition(
  p_request uuid, p_action text, p_role text, p_actor uuid, p_note text DEFAULT NULL, p_audience text DEFAULT 'all',
  p_by_link boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_order uuid;
  o public.orders;
  r public.order_issue_requests;
  p public.order_issue_policy;
  v_to text;
  v_final boolean;
BEGIN
  SELECT order_id INTO v_order FROM public.order_issue_requests WHERE id = p_request;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
  -- Always the order first, then the request, so two calls can never wait on each other.
  SELECT * INTO o FROM public.orders WHERE id = v_order FOR UPDATE;
  SELECT * INTO r FROM public.order_issue_requests WHERE id = p_request FOR UPDATE;
  SELECT * INTO STRICT p FROM public.order_issue_policy WHERE id;
  IF p_role = 'buyer' AND p_by_link IS NOT TRUE AND (p_actor IS NULL OR r.buyer_user_id IS DISTINCT FROM p_actor) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  v_final := r.final;
  IF p_action IN ('reply', 'reject', 'advise') AND coalesce(btrim(p_note), '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'note');
  END IF;

  IF p_action = 'reply' AND p_role IN ('buyer', 'seller', 'co_owner', 'admin') THEN
    IF r.status NOT IN ('requested', 'under_review', 'escalated') THEN RETURN jsonb_build_object('ok', false, 'code', 'status'); END IF;
    -- An answer the buyer can see moves the request on.
    v_to := CASE WHEN p_role IN ('seller', 'co_owner') AND p_audience = 'all' AND r.status = 'requested'
                 THEN 'under_review' ELSE r.status END;
  ELSIF p_action = 'reject' AND p_role = 'seller' THEN
    -- A stall seller cannot close what PixeoCommerce is already deciding. A Store owner has the last word.
    IF r.status NOT IN ('requested', 'under_review') AND NOT (r.status = 'escalated' AND NOT r.is_stall) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'status');
    END IF;
    -- After the time to answer, a stall seller can still say yes, but a no is up to PixeoCommerce.
    IF r.is_stall AND r.respond_by <= now() THEN RETURN jsonb_build_object('ok', false, 'code', 'late'); END IF;
    v_to := 'rejected';
    v_final := r.escalated_at IS NOT NULL;
  ELSIF p_action = 'reject' AND p_role = 'admin' THEN
    IF NOT r.is_stall THEN RETURN jsonb_build_object('ok', false, 'code', 'store_decides'); END IF;
    IF r.status NOT IN ('requested', 'under_review', 'escalated') THEN RETURN jsonb_build_object('ok', false, 'code', 'status'); END IF;
    v_to := 'rejected';
    v_final := true;
  ELSIF p_action = 'advise' AND p_role = 'admin' THEN
    -- PixeoCommerce's view on a Store request. The owner still decides.
    IF r.is_stall OR r.status <> 'escalated' THEN RETURN jsonb_build_object('ok', false, 'code', 'status'); END IF;
    v_to := 'under_review';
  ELSIF p_action = 'escalate' AND p_role IN ('buyer', 'system') THEN
    -- A reply does not stop the clock: only a decision does.
    IF p_role = 'system' AND NOT (r.is_stall AND r.status IN ('requested', 'under_review') AND r.respond_by <= now()) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'status');
    END IF;
    IF r.escalated_at IS NOT NULL OR r.final THEN RETURN jsonb_build_object('ok', false, 'code', 'escalated_before'); END IF;
    IF NOT ((r.status = 'rejected' AND r.escalate_until > now())
            OR (r.status IN ('requested', 'under_review') AND r.respond_by <= now())) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'too_early');
    END IF;
    v_to := 'escalated';
  ELSIF p_action = 'cancel' AND p_role = 'buyer' THEN
    IF r.status NOT IN ('requested', 'under_review', 'escalated') AND NOT (r.status = 'rejected' AND NOT r.final) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'status');
    END IF;
    v_to := 'cancelled';
    v_final := true;
  ELSIF p_action = 'expire' AND p_role = 'system' THEN
    IF NOT (r.status = 'rejected' AND NOT r.final AND r.escalate_until <= now()) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'status');
    END IF;
    v_to := 'rejected';
    v_final := true;
  ELSE
    RETURN jsonb_build_object('ok', false, 'code', 'action');
  END IF;

  UPDATE public.order_issue_requests SET
      status = v_to,
      final = v_final,
      escalated_at = CASE WHEN p_action = 'escalate' THEN now() ELSE escalated_at END,
      escalate_until = CASE WHEN p_action <> 'reject' THEN escalate_until
                            WHEN v_final THEN NULL
                            WHEN r.is_stall THEN now() + make_interval(hours => p.stall_escalation_hours)
                            ELSE now() + make_interval(days => p.store_escalation_days) END,
      decided_role = CASE WHEN p_action = 'reject' THEN p_role WHEN p_action = 'escalate' THEN NULL ELSE decided_role END,
      decided_by = CASE WHEN p_action = 'reject' THEN p_actor WHEN p_action = 'escalate' THEN NULL ELSE decided_by END,
      decided_at = CASE WHEN p_action = 'reject' THEN now() WHEN p_action = 'escalate' THEN NULL ELSE decided_at END,
      resolved_at = CASE WHEN v_to IN ('rejected', 'cancelled') THEN coalesce(resolved_at, now()) ELSE NULL END,
      updated_at = now()
    WHERE id = r.id;
  INSERT INTO public.order_issue_events (request_id, actor_role, actor_user_id, kind, from_status, to_status, note, audience)
    VALUES (r.id, p_role, p_actor, p_action, r.status, v_to, nullif(btrim(p_note), ''), p_audience);
  IF v_to IN ('rejected', 'cancelled') AND v_final THEN
    PERFORM public.order_issue_unfreeze(r.order_id, r.id);
  END IF;
  RETURN jsonb_build_object('ok', true, 'status', v_to, 'from', r.status, 'final', v_final);
END $$;

-- 10. Set the refund aside before Stripe is called. The limits are checked here, under the order lock.
CREATE OR REPLACE FUNCTION public.order_issue_reserve_refund(
  p_request uuid, p_role text, p_actor uuid, p_full boolean, p_refund_minor integer, p_deduction_minor integer,
  p_note text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_order uuid;
  o public.orders;
  r public.order_issue_requests;
  v_left integer;
  v_payout_left integer;
  v_refund integer;
  v_deduct integer;
  v_freeze boolean;
BEGIN
  SELECT order_id INTO v_order FROM public.order_issue_requests WHERE id = p_request;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
  SELECT * INTO o FROM public.orders WHERE id = v_order FOR UPDATE;
  SELECT * INTO r FROM public.order_issue_requests WHERE id = p_request FOR UPDATE;

  IF p_role IS NULL OR p_role NOT IN ('seller', 'admin') OR p_full IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'action');
  END IF;
  IF p_role = 'admin' AND NOT r.is_stall THEN RETURN jsonb_build_object('ok', false, 'code', 'store_decides'); END IF;
  IF r.status NOT IN ('requested', 'under_review', 'escalated') THEN RETURN jsonb_build_object('ok', false, 'code', 'status'); END IF;
  IF o.payment_status NOT IN ('paid', 'partially_refunded') THEN RETURN jsonb_build_object('ok', false, 'code', 'not_paid'); END IF;
  IF o.payout_status = 'disputed' THEN RETURN jsonb_build_object('ok', false, 'code', 'disputed'); END IF;
  IF o.payout_status = 'releasing' THEN RETURN jsonb_build_object('ok', false, 'code', 'payout_busy'); END IF;
  IF o.withdrawal_status IN ('requested', 'approved') THEN RETURN jsonb_build_object('ok', false, 'code', 'withdrawal'); END IF;

  v_left := round(o.total * 100)::integer - round(coalesce(o.refunded_amount, 0) * 100)::integer;
  v_payout_left := CASE WHEN r.is_stall THEN coalesce(o.seller_payout_minor, 0) - o.issue_seller_deduction_minor ELSE 0 END;
  IF v_left <= 0 THEN RETURN jsonb_build_object('ok', false, 'code', 'amount'); END IF;
  IF p_full THEN
    v_refund := v_left;
    v_deduct := GREATEST(v_payout_left, 0);
  ELSE
    v_refund := p_refund_minor;
    v_deduct := CASE WHEN r.is_stall THEN p_deduction_minor ELSE 0 END;
    IF v_refund IS NULL OR v_refund <= 0 OR v_refund >= v_left THEN RETURN jsonb_build_object('ok', false, 'code', 'amount'); END IF;
    -- A partial stall refund must leave the seller something; otherwise it has to be a full refund.
    IF r.is_stall AND (v_deduct IS NULL OR v_deduct <= 0 OR v_deduct > v_refund OR v_deduct >= v_payout_left) THEN
      RETURN jsonb_build_object('ok', false, 'code', 'amount');
    END IF;
  END IF;

  v_freeze := coalesce(r.is_stall AND o.payout_status = 'held', false);
  UPDATE public.orders SET
      issue_refunded_minor = issue_refunded_minor + v_refund,
      issue_seller_deduction_minor = issue_seller_deduction_minor + v_deduct,
      payout_status = CASE WHEN v_freeze THEN 'frozen' ELSE payout_status END,
      problem_reported_at = CASE WHEN v_freeze THEN now() ELSE problem_reported_at END,
      problem_reason = CASE WHEN v_freeze THEN 'Refund request:' || r.id::text ELSE problem_reason END,
      updated_at = now()
    WHERE id = o.id;
  UPDATE public.order_issue_requests SET
      status = 'approved', refund_full = p_full, refund_minor = v_refund, seller_deduction_minor = v_deduct,
      refund_attempt = refund_attempt + 1, refund_error = NULL,
      decided_role = p_role, decided_by = p_actor, decided_at = now(),
      froze_payout = froze_payout OR v_freeze, updated_at = now()
    WHERE id = r.id;
  INSERT INTO public.order_issue_events (request_id, actor_role, actor_user_id, kind, from_status, to_status, note)
    VALUES (r.id, p_role, p_actor, 'approve', r.status, 'approved', nullif(btrim(p_note), ''));
  RETURN jsonb_build_object('ok', true, 'refund_minor', v_refund, 'deduction_minor', v_deduct);
END $$;

-- 11. Stripe refunded it. p_charge_refunded_minor is Stripe's running total for the payment, so a webhook
-- that came first is never counted twice.
CREATE OR REPLACE FUNCTION public.order_issue_finalize_refund(
  p_request uuid, p_refund_id text, p_charge_refunded_minor integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_order uuid;
  o public.orders;
  r public.order_issue_requests;
  v_total integer;
  v_refunded integer;
  v_full boolean;
BEGIN
  SELECT order_id INTO v_order FROM public.order_issue_requests WHERE id = p_request;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
  SELECT * INTO o FROM public.orders WHERE id = v_order FOR UPDATE;
  SELECT * INTO r FROM public.order_issue_requests WHERE id = p_request FOR UPDATE;
  IF r.status = 'refunded' THEN RETURN jsonb_build_object('ok', true, 'duplicate', true); END IF;
  IF r.status <> 'approved' THEN RETURN jsonb_build_object('ok', false, 'code', 'status'); END IF;

  v_total := round(o.total * 100);
  v_refunded := LEAST(v_total,
    GREATEST(round(coalesce(o.refunded_amount, 0) * 100)::integer, p_charge_refunded_minor, r.refund_minor));
  v_full := v_refunded >= v_total;
  UPDATE public.orders SET
      refunded_amount = round(v_refunded / 100.0, 2),
      refunded_at = now(),
      refund_status = CASE WHEN NOT v_full THEN 'partial' WHEN r.is_stall THEN 'refunded' ELSE 'full' END,
      payment_status = CASE WHEN v_full THEN 'refunded' WHEN r.is_stall THEN payment_status ELSE 'partially_refunded' END,
      status = CASE WHEN v_full THEN 'refunded' ELSE status END,
      payout_status = CASE WHEN v_full AND r.is_stall THEN 'refunded' ELSE payout_status END,
      stripe_transfer_reversal_id = CASE WHEN v_full AND r.is_stall
        THEN coalesce(stripe_transfer_reversal_id, r.stripe_transfer_reversal_id) ELSE stripe_transfer_reversal_id END,
      updated_at = now()
    WHERE id = o.id;
  UPDATE public.order_issue_requests SET status = 'refunded', final = true, stripe_refund_id = p_refund_id,
      refund_error = NULL, resolved_at = now(), updated_at = now() WHERE id = r.id;
  INSERT INTO public.order_issue_events (request_id, actor_role, kind, from_status, to_status)
    VALUES (r.id, 'system', 'refunded', 'approved', 'refunded');
  IF NOT v_full THEN PERFORM public.order_issue_unfreeze(o.id, r.id); END IF;
  RETURN jsonb_build_object('ok', true, 'full', v_full);
END $$;

-- 12. Stripe said no for certain and no money moved: give the reservation back.
CREATE OR REPLACE FUNCTION public.order_issue_fail_refund(p_request uuid, p_error text, p_escalate boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_order uuid;
  r public.order_issue_requests;
  v_to text;
BEGIN
  SELECT order_id INTO v_order FROM public.order_issue_requests WHERE id = p_request;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
  PERFORM 1 FROM public.orders WHERE id = v_order FOR UPDATE;
  SELECT * INTO r FROM public.order_issue_requests WHERE id = p_request FOR UPDATE;
  IF r.status <> 'approved' THEN RETURN jsonb_build_object('ok', false, 'code', 'status'); END IF;
  -- The seller already gave the money back, so this must go forward, not back.
  IF r.stripe_transfer_reversal_id IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'reversed'); END IF;
  v_to := CASE WHEN r.is_stall AND (p_escalate OR r.escalated_at IS NOT NULL) THEN 'escalated' ELSE 'under_review' END;
  UPDATE public.orders SET
      issue_refunded_minor = GREATEST(0, issue_refunded_minor - r.refund_minor),
      issue_seller_deduction_minor = GREATEST(0, issue_seller_deduction_minor - r.seller_deduction_minor),
      updated_at = now()
    WHERE id = v_order;
  UPDATE public.order_issue_requests SET status = v_to,
      escalated_at = CASE WHEN v_to = 'escalated' THEN coalesce(escalated_at, now()) ELSE escalated_at END,
      refund_full = NULL, refund_minor = NULL, seller_deduction_minor = NULL,
      decided_role = NULL, decided_by = NULL, decided_at = NULL,
      refund_error = left(p_error, 500), updated_at = now()
    WHERE id = r.id;
  INSERT INTO public.order_issue_events (request_id, actor_role, kind, from_status, to_status, note, audience)
    VALUES (r.id, 'system', 'refund_failed', 'approved', v_to, left(p_error, 500), 'seller');
  RETURN jsonb_build_object('ok', true, 'status', v_to);
END $$;

-- 13. Claim one photo slot. The path is made here, never taken from the caller.
CREATE OR REPLACE FUNCTION public.order_issue_add_photo(
  p_request uuid, p_buyer uuid, p_mime text, p_bytes integer, p_sha256 text, p_by_link boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  r public.order_issue_requests;
  v_max integer;
  v_id uuid := gen_random_uuid();
  v_path text;
  v_same uuid;
BEGIN
  SELECT * INTO r FROM public.order_issue_requests WHERE id = p_request FOR UPDATE;
  IF NOT FOUND OR (p_by_link IS NOT TRUE AND (p_buyer IS NULL OR r.buyer_user_id IS DISTINCT FROM p_buyer)) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'not_found');
  END IF;
  IF r.status NOT IN ('requested', 'under_review', 'escalated') THEN RETURN jsonb_build_object('ok', false, 'code', 'status'); END IF;
  SELECT id INTO v_same FROM public.order_issue_photos
    WHERE request_id = r.id AND sha256 = p_sha256 AND uploaded_at IS NOT NULL LIMIT 1;
  IF FOUND THEN RETURN jsonb_build_object('ok', true, 'id', v_same, 'duplicate', true); END IF;
  SELECT max_photos INTO STRICT v_max FROM public.order_issue_policy WHERE id;
  -- An upload that died does not use up a slot for long.
  IF (SELECT count(*) FROM public.order_issue_photos WHERE request_id = r.id
        AND (uploaded_at IS NOT NULL OR created_at > now() - interval '2 minutes')) >= v_max THEN
    RETURN jsonb_build_object('ok', false, 'code', 'photo_limit');
  END IF;
  v_path := r.id::text || '/' || v_id::text ||
    CASE p_mime WHEN 'image/png' THEN '.png' WHEN 'image/webp' THEN '.webp' ELSE '.jpg' END;
  INSERT INTO public.order_issue_photos (id, request_id, path, mime, bytes, sha256)
    VALUES (v_id, r.id, v_path, p_mime, p_bytes, p_sha256);
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'path', v_path);
END $$;

-- 14. An order refunded some other way (cancelled by the seller, refunded in Stripe) closes its open request.
-- One with its own refund on the way ('approved') is finished by the refund code instead.
CREATE OR REPLACE FUNCTION public.order_issue_close_on_refund() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  WITH was AS (
    SELECT id, status FROM public.order_issue_requests WHERE order_id = NEW.id
       AND (status IN ('requested', 'under_review', 'escalated') OR (status = 'rejected' AND NOT final)) FOR UPDATE
  ), closed AS (
    UPDATE public.order_issue_requests r SET status = 'refunded', final = true, resolved_at = now(), updated_at = now()
      FROM was WHERE r.id = was.id RETURNING r.id, was.status AS old_status
  )
  INSERT INTO public.order_issue_events (request_id, actor_role, kind, from_status, to_status)
    SELECT id, 'system', 'order_refunded', old_status, 'refunded' FROM closed;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS order_issue_close_on_refund ON public.orders;
CREATE TRIGGER order_issue_close_on_refund AFTER UPDATE OF payment_status ON public.orders
  FOR EACH ROW WHEN (NEW.payment_status = 'refunded' AND OLD.payment_status IS DISTINCT FROM 'refunded')
  EXECUTE FUNCTION public.order_issue_close_on_refund();

-- 15. Store orders join a buyer's account the same way stall orders do: only by an email they have proven.
-- Store orders keep the email on the customer record, not on the order.
CREATE INDEX IF NOT EXISTS customers_lower_email ON public.customers (lower(email));
CREATE INDEX IF NOT EXISTS orders_unclaimed_customer ON public.orders (customer_id) WHERE buyer_user_id IS NULL;
CREATE OR REPLACE FUNCTION public.stall_link_buyer(p_user uuid, p_email text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.orders SET buyer_user_id = p_user
   WHERE is_stall_order AND buyer_user_id IS NULL AND payment_status <> 'pending'
     AND lower(address->>'email') = lower(p_email);
  UPDATE public.orders o SET buyer_user_id = p_user
    FROM public.customers c
   WHERE o.customer_id = c.id AND c.store_id = o.store_id AND NOT o.is_stall_order
     AND o.buyer_user_id IS NULL AND o.payment_status <> 'pending'
     AND lower(c.email) = lower(p_email);
  -- Requests made as a guest, through the order's private link.
  UPDATE public.order_issue_requests r SET buyer_user_id = p_user
    FROM public.orders o
   WHERE r.order_id = o.id AND r.buyer_user_id IS NULL AND o.buyer_user_id = p_user;
  UPDATE public.stall_threads SET buyer_user_id = p_user
   WHERE buyer_user_id IS NULL AND lower(buyer_email) = lower(p_email);
END $$;

REVOKE ALL ON FUNCTION
  public.order_issue_return_days(),
  public.order_issue_unfreeze(uuid, uuid),
  public.order_issue_open(uuid, uuid, text, text, jsonb, integer, boolean),
  public.order_issue_transition(uuid, text, text, uuid, text, text, boolean),
  public.order_issue_reserve_refund(uuid, text, uuid, boolean, integer, integer, text),
  public.order_issue_finalize_refund(uuid, text, integer),
  public.order_issue_fail_refund(uuid, text, boolean),
  public.order_issue_add_photo(uuid, uuid, text, integer, text, boolean),
  public.order_issue_close_on_refund(),
  public.stall_link_buyer(uuid, text)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
  public.order_issue_open(uuid, uuid, text, text, jsonb, integer, boolean),
  public.order_issue_transition(uuid, text, text, uuid, text, text, boolean),
  public.order_issue_reserve_refund(uuid, text, uuid, boolean, integer, integer, text),
  public.order_issue_finalize_refund(uuid, text, integer),
  public.order_issue_fail_refund(uuid, text, boolean),
  public.order_issue_add_photo(uuid, uuid, text, integer, text, boolean),
  public.stall_link_buyer(uuid, text)
TO service_role;
