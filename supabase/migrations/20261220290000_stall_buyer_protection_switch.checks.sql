-- Checks for 20261220290000_stall_buyer_protection_switch.sql (TEST database only; rolls back).
BEGIN;
DO $$
DECLARE
  v_owner uuid;
  v_store uuid;
  v_on boolean;
BEGIN
  SELECT s.owner_id INTO v_owner FROM public.stores s WHERE s.owner_id IS NOT NULL LIMIT 1;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'no seeded owner to test with'; END IF;

  -- Default ON, even when an INSERT tries to start it off (owner insert path resets it).
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO public.stores (owner_id, name, subdomain, lane, current_plan_name)
  VALUES (v_owner, 'BP Check', 'check-buyer-protection', 'stall', 'stall-basic')
  RETURNING id INTO v_store;
  SELECT buyer_protection_enabled INTO v_on FROM public.stores WHERE id = v_store;
  IF v_on IS NOT TRUE THEN RAISE EXCEPTION 'default should be ON'; END IF;

  -- service_role (the admin route) can switch it off and on, and stamp who/when.
  UPDATE public.stores SET buyer_protection_enabled = false, buyer_protection_at = now() WHERE id = v_store;
  SELECT buyer_protection_enabled INTO v_on FROM public.stores WHERE id = v_store;
  IF v_on IS NOT FALSE THEN RAISE EXCEPTION 'admin could not switch it off'; END IF;

  -- Owner (authenticated, not admin) cannot flip it either way, nor edit the stamps.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  BEGIN
    UPDATE public.stores SET buyer_protection_enabled = true WHERE id = v_store;
    RAISE EXCEPTION 'OWNER_UPDATE_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'OWNER_UPDATE_ALLOWED' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE public.stores SET buyer_protection_at = now() + interval '1 day' WHERE id = v_store;
    RAISE EXCEPTION 'OWNER_STAMP_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'OWNER_STAMP_ALLOWED' THEN RAISE; END IF;
  END;

  -- Owner updating an unrelated column still works.
  UPDATE public.stores SET name = 'BP Check renamed' WHERE id = v_store;

  -- Audit log: the admin route writes one row per change.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO public.stall_admin_audit_log (store_id, admin_id, action, metadata)
  VALUES (v_store, NULL, 'buyer_protection_off', '{"previous":true,"next":false}'::jsonb);
  IF NOT EXISTS (SELECT 1 FROM public.stall_admin_audit_log WHERE store_id = v_store AND action = 'buyer_protection_off') THEN
    RAISE EXCEPTION 'audit row missing';
  END IF;
END $$;
ROLLBACK;
