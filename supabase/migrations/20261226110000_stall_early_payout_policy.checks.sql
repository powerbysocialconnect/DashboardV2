-- Checks for 20261226110000_stall_early_payout_policy.sql
BEGIN;

SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
  v_nullable text;
  v_default text;
  v_type text;
  v_owner uuid := gen_random_uuid();
  v_store uuid := gen_random_uuid();
  v_rejected boolean;
  v_val text;
BEGIN
  -- 1. Column metadata: text, nullable, no default.
  SELECT is_nullable, column_default, data_type
    INTO v_nullable, v_default, v_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'stores' AND column_name = 'early_payout_policy';

  IF v_type IS DISTINCT FROM 'text' OR v_nullable IS DISTINCT FROM 'YES' OR v_default IS NOT NULL THEN
    RAISE EXCEPTION 'early_payout_policy metadata mismatch: type=%, nullable=%, default=%', v_type, v_nullable, v_default;
  END IF;

  -- 2. Allowed values under service_role: NULL, automatic, always, never; reject invalid.
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO auth.users (id, email) VALUES (v_owner, 'early-payout-check@test.local');
  INSERT INTO public.stores (id, owner_id, name, subdomain, early_payout_policy)
  VALUES (v_store, v_owner, 'Early Policy Check Stall', 'early-policy-check-test', NULL);

  UPDATE public.stores SET early_payout_policy = 'automatic' WHERE id = v_store;
  UPDATE public.stores SET early_payout_policy = 'always' WHERE id = v_store;
  UPDATE public.stores SET early_payout_policy = 'never' WHERE id = v_store;
  UPDATE public.stores SET early_payout_policy = NULL WHERE id = v_store;

  v_rejected := false;
  BEGIN
    UPDATE public.stores SET early_payout_policy = 'sometimes' WHERE id = v_store;
  EXCEPTION WHEN check_violation THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Invalid early_payout_policy value was not rejected';
  END IF;

  -- 3. Trigger guard blocks authenticated role on INSERT (strips to NULL) and UPDATE (raises).
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);

  INSERT INTO public.stores (id, owner_id, name, subdomain, early_payout_policy)
  VALUES (gen_random_uuid(), v_owner, 'Sneaky Insert Stall', 'sneaky-insert-early-test', 'always')
  RETURNING early_payout_policy INTO v_val;
  IF v_val IS NOT NULL THEN
    RAISE EXCEPTION 'Authenticated INSERT was allowed to set early_payout_policy=%', v_val;
  END IF;

  v_rejected := false;
  BEGIN
    UPDATE public.stores SET early_payout_policy = 'always' WHERE id = v_store;
  EXCEPTION WHEN raise_exception THEN
    v_rejected := true;
  END;
  IF NOT v_rejected THEN
    RAISE EXCEPTION 'Authenticated UPDATE of early_payout_policy was not blocked';
  END IF;
END $$;

ROLLBACK;