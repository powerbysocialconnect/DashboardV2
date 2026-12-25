-- Verification checks for 20261225183000_bookings_plan_row.sql
DO $$
DECLARE
  v_plan public.plans;
BEGIN
  SELECT * INTO v_plan
  FROM public.plans
  WHERE slug = 'website-bookings-blog';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Missing public.plans row for website-bookings-blog';
  END IF;

  IF v_plan.max_products IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'Expected max_products = 0 for website-bookings-blog, got %', v_plan.max_products;
  END IF;

  IF v_plan.custom_domain_allowed IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Expected custom_domain_allowed = true for website-bookings-blog';
  END IF;

  IF v_plan.stripe_connect_allowed IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Expected stripe_connect_allowed = true for website-bookings-blog';
  END IF;
END;
$$;
