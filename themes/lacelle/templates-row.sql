-- Lacelle templates row (FILE ONLY — DO NOT RUN against live DB without founder approval)
-- Plan tier: to be decided (founder fills in required_subscription_plans before running)
-- Matches public.templates columns:
--   id, name, category, description, image_url, tags, created_at, updated_at,
--   preview_url, image_urls, is_featured, category_id, required_subscription_plans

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
  'lacelle',
  'Lacelle',
  'Beauty & Hair',
  'An editorial hair studio storefront with lilac-white surfaces, Bodoni Moda serif headlines, Pinyon Script accents and blush-pink details. Fully editable with wishlist, drop-down search, product variant selectors and blog support.',
  '/themes/lacelle/preview.png',
  array['hair', 'beauty', 'editorial', 'bundles', 'wigs', 'boutique'],
  'https://demos.pixeocommerce.com/lacelle/',
  array['/themes/lacelle/preview.png'],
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
