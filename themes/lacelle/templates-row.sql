-- Lacelle templates row. FILE ONLY, NOT RUN. Do not run against live without founder approval.
-- Plan: Free: every plan. The founder asked for one hair theme free and one paid without saying which;
-- this is our default and can be swapped on the "plans" line below.
-- An empty plan list gives the theme to EVERY plan, so a null list stops this file with an error.
-- Safe to run twice: an existing template with this name is left as it is.
do $$
declare
  plans text[] := '{}'::text[]; -- swap: array['premium-store'] and set THEME_REQUIRED_TIER["lacelle"] = 2 (now 0) in lib/billing/plans.ts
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
