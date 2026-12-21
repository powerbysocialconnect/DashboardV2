-- PixeoCommerce Stalls — Co-Owners, Team Invites, RLS & Audit Log (Phase 3)
-- Local/TEST migration only; never applied to live without founder approval.

-- 1. Stall members (co-owners; primary owner remains stores.owner_id)
CREATE TABLE IF NOT EXISTS public.stall_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'co_owner' CHECK (role IN ('owner', 'co_owner')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CONSTRAINT stall_members_store_user_unique UNIQUE (store_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_stall_members_user_active
  ON public.stall_members (user_id, status);
CREATE INDEX IF NOT EXISTS idx_stall_members_store_active
  ON public.stall_members (store_id, status);

-- 2. Single-use hashed co-owner invites (7-day expiry)
CREATE TABLE IF NOT EXISTS public.stall_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  email_normalized text NOT NULL CHECK (
    email_normalized = lower(trim(email_normalized)) AND position('@' in email_normalized) > 1
  ),
  role text NOT NULL DEFAULT 'co_owner' CHECK (role IN ('co_owner')),
  token_hash text NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stall_invites_store_pending
  ON public.stall_invites (store_id, accepted_at, revoked_at, expires_at);

-- 3. Audit trail for owner/co-owner edits (items, orders, discounts, sales, settings, messages, team)
CREATE TABLE IF NOT EXISTS public.stall_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text,
  actor_role text NOT NULL CHECK (actor_role IN ('owner', 'co_owner', 'admin')),
  area text NOT NULL,
  entity_id text,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stall_audit_log_store_created
  ON public.stall_audit_log (store_id, created_at DESC);

-- 4. Additive audit columns on existing tables (safe when run on baseline or full schema)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF to_regclass('public.stall_chat_messages') IS NOT NULL THEN
    ALTER TABLE public.stall_chat_messages
      ADD COLUMN IF NOT EXISTS sender_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 5. Non-recursive SECURITY DEFINER helpers for RLS (SET search_path = '')
CREATE OR REPLACE FUNCTION public.is_stall_owner(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = p_store_id
      AND s.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_stall_member(p_store_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.stall_members m
    WHERE m.store_id = p_store_id
      AND m.user_id = auth.uid()
      AND m.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.is_stall_owner(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_stall_owner(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_stall_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_stall_member(uuid) TO authenticated, service_role;

-- 6. RLS on new tables (owner-only invites, scoped reads, service_role writes)
ALTER TABLE public.stall_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members and stall owners read stall_members" ON public.stall_members;
CREATE POLICY "Members and stall owners read stall_members"
  ON public.stall_members
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_stall_owner(store_id)
    OR public.is_admin()
  );

GRANT SELECT ON TABLE public.stall_members TO authenticated;
GRANT ALL ON TABLE public.stall_members TO service_role;

ALTER TABLE public.stall_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Stall owners read stall_invites" ON public.stall_invites;
CREATE POLICY "Stall owners read stall_invites"
  ON public.stall_invites
  FOR SELECT
  TO authenticated
  USING (
    public.is_stall_owner(store_id)
    OR public.is_admin()
  );

GRANT SELECT ON TABLE public.stall_invites TO authenticated;
GRANT ALL ON TABLE public.stall_invites TO service_role;

ALTER TABLE public.stall_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Stall owners and members read stall_audit_log" ON public.stall_audit_log;
CREATE POLICY "Stall owners and members read stall_audit_log"
  ON public.stall_audit_log
  FOR SELECT
  TO authenticated
  USING (
    public.is_stall_owner(store_id)
    OR public.is_stall_member(store_id)
    OR public.is_admin()
  );

GRANT SELECT ON TABLE public.stall_audit_log TO authenticated;
GRANT ALL ON TABLE public.stall_audit_log TO service_role;

-- 7. Extend existing table RLS for active co-owners.
-- No policy on public.stores at all for co-owners: a browser-client SELECT would expose the
-- whole row (Stripe/payout ids, trader details). Co-owners read stall details only through
-- the service-role dashboard APIs, which return safe columns. NEVER grant UPDATE on stores.
DROP POLICY IF EXISTS "Stall members can view shared stall" ON public.stores;

DROP POLICY IF EXISTS "Stall members can manage stall products" ON public.products;
CREATE POLICY "Stall members can manage stall products"
  ON public.products
  FOR ALL
  TO authenticated
  USING (public.is_stall_member(store_id))
  WITH CHECK (public.is_stall_member(store_id));

DROP POLICY IF EXISTS "Stall members can manage stall categories" ON public.categories;
CREATE POLICY "Stall members can manage stall categories"
  ON public.categories
  FOR ALL
  TO authenticated
  USING (public.is_stall_member(store_id))
  WITH CHECK (public.is_stall_member(store_id));

DROP POLICY IF EXISTS "Stall members can view stall orders" ON public.orders;
CREATE POLICY "Stall members can view stall orders"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (public.is_stall_member(store_id));

-- Guard optional stall_discounts / stall_sales tables if Phase 1 migration is already present
DO $$
BEGIN
  IF to_regclass('public.stall_discounts') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Stall members read stall discounts" ON public.stall_discounts';
    EXECUTE 'CREATE POLICY "Stall members read stall discounts" ON public.stall_discounts FOR SELECT TO authenticated USING (public.is_stall_member(store_id))';
  END IF;
  IF to_regclass('public.stall_sales') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Stall members read stall sales" ON public.stall_sales';
    EXECUTE 'CREATE POLICY "Stall members read stall sales" ON public.stall_sales FOR SELECT TO authenticated USING (public.is_stall_member(store_id))';
  END IF;
END $$;

-- 8. Atomic invite creation & acceptance RPCs (lock stores row FOR UPDATE to prevent seat races)
CREATE OR REPLACE FUNCTION public.create_stall_invite_atomic(
  p_store_id uuid,
  p_email_normalized text,
  p_token_hash text,
  p_invited_by uuid,
  p_expires_at timestamptz,
  p_seat_limit integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_store public.stores%ROWTYPE;
  v_active_co_owners integer;
  v_pending_invites integer;
  v_invite_id uuid;
BEGIN
  SELECT * INTO v_store
  FROM public.stores
  WHERE id = p_store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'STALL_NOT_FOUND');
  END IF;

  IF v_store.owner_id <> p_invited_by THEN
    RETURN jsonb_build_object('ok', false, 'code', 'OWNER_ONLY');
  END IF;

  IF p_seat_limit <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'PLAN_UPGRADE_REQUIRED');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.stall_invites
    WHERE store_id = p_store_id
      AND email_normalized = p_email_normalized
      AND accepted_at IS NULL
      AND revoked_at IS NULL
      AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_INVITED');
  END IF;

  SELECT count(*) INTO v_active_co_owners
  FROM public.stall_members
  WHERE store_id = p_store_id
    AND role = 'co_owner'
    AND status = 'active';

  SELECT count(*) INTO v_pending_invites
  FROM public.stall_invites
  WHERE store_id = p_store_id
    AND accepted_at IS NULL
    AND revoked_at IS NULL
    AND expires_at > now();

  IF (v_active_co_owners + v_pending_invites) >= p_seat_limit THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'SEAT_LIMIT_REACHED',
      'active_co_owners', v_active_co_owners,
      'pending_invites', v_pending_invites,
      'seat_limit', p_seat_limit
    );
  END IF;

  INSERT INTO public.stall_invites (
    store_id, email_normalized, role, token_hash, invited_by, expires_at
  ) VALUES (
    p_store_id, p_email_normalized, 'co_owner', p_token_hash, p_invited_by, p_expires_at
  )
  RETURNING id INTO v_invite_id;

  RETURN jsonb_build_object('ok', true, 'id', v_invite_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_stall_invite_atomic(
  p_token_hash text,
  p_user_id uuid,
  p_user_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_invite public.stall_invites%ROWTYPE;
  v_store public.stores%ROWTYPE;
  v_plan text;
  v_seat_limit integer;
  v_active_co_owners integer;
  v_already_active boolean;
BEGIN
  SELECT * INTO v_invite
  FROM public.stall_invites
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_INVITE');
  END IF;

  IF v_invite.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVITE_REVOKED');
  END IF;

  IF v_invite.accepted_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVITE_ALREADY_USED');
  END IF;

  IF v_invite.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVITE_EXPIRED');
  END IF;

  IF v_invite.email_normalized <> lower(trim(coalesce(p_user_email, ''))) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'EMAIL_MISMATCH');
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id = v_invite.store_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'STALL_NOT_FOUND');
  END IF;

  IF v_store.owner_id = p_user_id THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ALREADY_OWNER');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.stall_members
    WHERE store_id = v_store.id
      AND user_id = p_user_id
      AND status = 'active'
  ) INTO v_already_active;

  v_plan := lower(trim(coalesce(v_store.current_plan_name, '')));
  v_seat_limit := CASE
    WHEN v_plan IN ('stall-pro', 'stall pro') THEN 3
    WHEN v_plan IN ('stall-plus', 'stall plus') THEN 1
    ELSE 0
  END;

  IF NOT v_already_active THEN
    SELECT count(*) INTO v_active_co_owners
    FROM public.stall_members
    WHERE store_id = v_store.id
      AND role = 'co_owner'
      AND status = 'active';

    IF v_active_co_owners >= v_seat_limit THEN
      RETURN jsonb_build_object('ok', false, 'code', 'SEAT_LIMIT_REACHED');
    END IF;
  END IF;

  INSERT INTO public.stall_members (
    store_id, user_id, role, status, invited_by, revoked_at
  ) VALUES (
    v_store.id, p_user_id, 'co_owner', 'active', v_invite.invited_by, NULL
  )
  ON CONFLICT (store_id, user_id)
  DO UPDATE SET
    role = 'co_owner',
    status = 'active',
    invited_by = EXCLUDED.invited_by,
    revoked_at = NULL;

  UPDATE public.stall_invites
  SET accepted_at = now(), accepted_by = p_user_id
  WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'ok', true,
    'store_id', v_store.id,
    'invite_id', v_invite.id,
    'invited_by', v_invite.invited_by
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_stall_invite_atomic(uuid, text, text, uuid, timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_stall_invite_atomic(uuid, text, text, uuid, timestamptz, integer) TO service_role;

REVOKE ALL ON FUNCTION public.accept_stall_invite_atomic(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_stall_invite_atomic(text, uuid, text) TO service_role;
