-- Lacelle templates row. FILE ONLY, NOT RUN. Do not run against live without founder approval.
-- Plan tier: to be decided. An empty or missing plan list gives the theme to EVERY plan,
-- so this file stops with an error until "plans" below is filled in.
-- Every plan on purpose: '{}'::text[]. Paid tiers: list the plan names inside array[...].
-- Safe to run twice: an existing template with this name is left as it is.
do $$
declare
  plans text[] := null; -- fill in once the founder has chosen
begin
  if plans is null then
    raise exception 'Lacelle was not added: choose its plans in this file first';
  end if;

  insert into public.templates (name, category, description, image_url, tags, preview_url, image_urls, is_featured, required_subscription_plans)
  select
    'Lacelle',
    'Beauty & Hair',
    'An editorial hair studio storefront with lilac-white surfaces, Bodoni Moda serif headlines, Pinyon Script accents and blush-pink details. Fully editable with wishlist, drop-down search, product variant selectors and blog support.',
    '/themes/lacelle/preview.png',
    array['hair', 'beauty', 'editorial', 'bundles', 'wigs', 'boutique'],
    'https://demos.pixeocommerce.com/lacelle/',
    array['/themes/lacelle/preview.png'],
    false,
    plans
  where not exists (select 1 from public.templates t where lower(t.name) = lower('Lacelle'));
end
$$;
