-- Checks for 20261220010000_stalls_money.sql
DO $$
DECLARE
  v_owner uuid;
  v_store uuid;
  v_order uuid;
BEGIN
  SELECT s.owner_id INTO v_owner FROM public.stores s WHERE s.owner_id IS NOT NULL LIMIT 1;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'no seeded owner to test with'; END IF;

  -- Authenticated user cannot self-set stripe_payouts_enabled or trader_verified_at on INSERT.
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  INSERT INTO public.stores (owner_id, name, subdomain, stripe_payouts_enabled, trader_verified_at)
  VALUES (v_owner, 'Money Check Stall', 'check-money-stall', true, now())
  RETURNING id INTO v_store;

  IF (SELECT stripe_payouts_enabled FROM public.stores WHERE id = v_store) = true
     OR (SELECT trader_verified_at FROM public.stores WHERE id = v_store) IS NOT NULL THEN
    RAISE EXCEPTION 'self-insert did not strip stripe_payouts_enabled / trader_verified_at';
  END IF;

  -- Authenticated user cannot self-verify trader or enable payouts on UPDATE.
  BEGIN
    UPDATE public.stores SET trader_verified_at = now() WHERE id = v_store;
    RAISE EXCEPTION 'SELF_VERIFY_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Cannot modify protected store payment%' THEN RAISE; END IF;
  END;

  BEGIN
    UPDATE public.stores SET stripe_payouts_enabled = true WHERE id = v_store;
    RAISE EXCEPTION 'SELF_PAYOUTS_ALLOWED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Cannot modify protected store payment%' THEN RAISE; END IF;
  END;

  -- Service role can update Connect flags, Trader verification, and create held stall orders.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  UPDATE public.stores
  SET lane = 'stall',
      current_plan_name = 'stall-pro',
      stripe_connect_type = 'express',
      stripe_charges_enabled = true,
      stripe_payouts_enabled = true,
      trader_verified_at = now()
  WHERE id = v_store;

  INSERT INTO public.orders (
    store_id, status, payment_status, total, subtotal, shipping_cost, currency,
    is_stall_order, buyer_protection_fee_minor, seller_payout_minor,
    buyer_country, buyer_state, shipping_service_name, shipping_speed, shipping_tracked,
    payout_status, release_at, buyer_access_token
  ) VALUES (
    v_store, 'paid', 'paid', 73.79, 66.00, 3.99, 'GBP',
    true, 380, 6999,
    'GB', NULL, 'Royal Mail Tracked 48', 'Standard', true,
    'held', now() + interval '2 days', 'tok_check_123'
  ) RETURNING id INTO v_order;

  IF (SELECT payout_status FROM public.orders WHERE id = v_order) <> 'held' THEN
    RAISE EXCEPTION 'stall order payout_status did not persist';
  END IF;

  -- Invalid payout_status rejected by CHECK constraint.
  BEGIN
    UPDATE public.orders SET payout_status = 'escrow' WHERE id = v_order;
    RAISE EXCEPTION 'INVALID_PAYOUT_STATUS_ALLOWED';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Shipping cap overrides enforce hard_cap_minor >= soft_cap_minor.
  BEGIN
    INSERT INTO public.stall_shipping_cap_overrides (country_code, carrier_name, service_name, soft_cap_minor, hard_cap_minor)
    VALUES ('GB', 'Royal Mail', 'Tracked 48', 500, 400);
    RAISE EXCEPTION 'HARD_BELOW_SOFT_ALLOWED';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  -- Cleanup.
  DELETE FROM public.orders WHERE id = v_order;
  DELETE FROM public.stores WHERE id = v_store;
END $$;
