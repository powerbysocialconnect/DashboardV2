-- Lacelle templates row (FILE ONLY — DO NOT RUN against live DB without founder approval)
-- Plan tier: to be decided (founder chooses plan tier before running)

insert into public.templates (
  code,
  name,
  description,
  tags,
  is_active
) values (
  'lacelle',
  'Lacelle',
  'An editorial hair studio storefront with lilac-white surfaces, Bodoni Moda serif headlines, Pinyon Script accents and blush-pink details. Fully editable with wishlist, drop-down search, product variant selectors and blog support.',
  array['hair', 'beauty', 'editorial', 'bundles', 'wigs', 'boutique'],
  true
)
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  tags = excluded.tags,
  is_active = excluded.is_active;
