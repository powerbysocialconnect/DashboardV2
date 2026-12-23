-- Templates row for Onyx Row. NOT RUN.
-- Do NOT run against the live database without founder approval.
-- Plan tier: to be decided. Set required_subscription_plans and is_active once it is.

INSERT INTO templates (
  name,
  slug,
  code,
  description,
  tags,
  required_subscription_plans,
  is_active
)
VALUES (
  'Onyx Row',
  'onyx-row',
  'onyx-row',
  'A sharp black and lilac store for hair, wigs and beauty, with tall headlines and square product cards.',
  ARRAY['hair', 'wigs', 'beauty', 'black', 'lilac'],
  ARRAY[]::text[],
  false
)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  tags = EXCLUDED.tags;
