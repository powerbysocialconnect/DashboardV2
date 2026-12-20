-- PixeoCommerce Stalls: buying a custom domain (Plus/Pro), fulfilled by hand.
-- Money rule: the owner pays first (a yearly Stripe subscription). We then register the domain ourselves and add it
-- to the stall. If we cannot register it, an admin refunds the first payment in full. Nothing is bought automatically
-- unless STALL_DOMAIN_AUTO_BUY is switched on (off by default).
-- Written only by our server (service role): RLS on, no policies. The registrant contact is kept only while an admin
-- needs it, then blanked.
--
-- Statuses: awaiting_payment, domain_upgrade_needed (paid, an admin must register the domain), registering (the
-- automatic path is working on it), purchased (registered, DNS pending), connected (added to the project, waiting
-- for DNS), active (live), failed_refunded, refund_failed, cancelled.

CREATE TABLE IF NOT EXISTS public.stall_domain_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  domain text NOT NULL CHECK (domain = lower(domain)),
  tld text NOT NULL,
  years integer NOT NULL DEFAULT 1 CHECK (years BETWEEN 1 AND 10),
  status text NOT NULL DEFAULT 'awaiting_payment' CHECK (status IN (
    'awaiting_payment', 'domain_upgrade_needed', 'registering', 'purchased', 'connected', 'active',
    'failed_refunded', 'refund_failed', 'cancelled'
  )),
  price_minor integer NOT NULL CHECK (price_minor > 0),
  currency text NOT NULL DEFAULT 'GBP' CHECK (currency IN ('GBP')),
  availability text NOT NULL DEFAULT 'unconfirmed' CHECK (availability IN ('available', 'unconfirmed')),
  expected_price_usd numeric(10, 2),
  contact jsonb,
  stripe_session_id text,
  stripe_subscription_id text,
  stripe_invoice_id text,
  registrar text NOT NULL DEFAULT 'manual' CHECK (registrar IN ('manual', 'vercel', 'mock')),
  attempts integer NOT NULL DEFAULT 0,
  auto_renew boolean NOT NULL DEFAULT true,
  admin_note text,
  error_code text,
  error_message text,
  paid_at timestamptz,
  purchased_at timestamptz,
  activated_at timestamptz,
  owner_notified_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stall_domain_orders_session_key UNIQUE (stripe_session_id),
  CONSTRAINT stall_domain_orders_subscription_key UNIQUE (stripe_subscription_id)
);
ALTER TABLE public.stall_domain_orders ENABLE ROW LEVEL SECURITY;

-- Two stalls can never both pay for the same domain: only one order per domain can be past the payment step.
CREATE UNIQUE INDEX IF NOT EXISTS stall_domain_orders_one_paid_per_domain
  ON public.stall_domain_orders (domain)
  WHERE status IN ('domain_upgrade_needed', 'registering', 'purchased', 'connected', 'active');

CREATE INDEX IF NOT EXISTS stall_domain_orders_store_idx ON public.stall_domain_orders (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stall_domain_orders_queue_idx ON public.stall_domain_orders (status, created_at);
