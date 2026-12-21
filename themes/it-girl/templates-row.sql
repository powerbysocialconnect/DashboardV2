-- Ready-to-run templates row for It Girl (Free Store theme).
-- Do NOT run against live DB without founder approval.
-- Image URL / preview thumbnail is added by the founder in template admin.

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
  'It Girl',
  'it-girl',
  'it-girl',
  'A blush-pink Polaroid boutique Free Store theme for dresses, heels, bags and occasionwear.',
  ARRAY['fashion', 'boutique', 'polaroid', 'blush', 'dresses', 'occasionwear', 'free'],
  ARRAY[]::text[],
  true
)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  tags = EXCLUDED.tags,
  required_subscription_plans = EXCLUDED.required_subscription_plans,
  is_active = EXCLUDED.is_active;
