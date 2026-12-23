-- Onyx Row templates row (FILE ONLY, NOT RUN. Do not run against live without founder approval)
-- Plan tier: to be decided (founder fills in required_subscription_plans before running)

insert into public.templates (
  id,
  name,
  category,
  description,
  image_url,
  tags,
  preview_url,
  image_urls,
  is_featured,
  required_subscription_plans
) values (
  'onyx-row',
  'Onyx Row',
  'Beauty & Hair',
  'A sharp black and lilac store for hair, wigs and beauty, with tall headlines and square product cards.',
  '/themes/onyx-row/preview.png',
  array['hair', 'wigs', 'beauty', 'black', 'lilac'],
  'https://demos.pixeocommerce.com/onyxrow/',
  array['/themes/onyx-row/preview.png'],
  false,
  null
)
on conflict (id) do update set
  name = excluded.name,
  category = excluded.category,
  description = excluded.description,
  image_url = excluded.image_url,
  tags = excluded.tags,
  preview_url = excluded.preview_url,
  image_urls = excluded.image_urls,
  is_featured = excluded.is_featured,
  required_subscription_plans = excluded.required_subscription_plans,
  updated_at = now();
