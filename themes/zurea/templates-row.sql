-- ZUREA templates row. FILE ONLY for live; already applied to TEST DB pixeocommerce-test (cxxejzrxeqydygwxpalz).
-- Do not run against live (lsfyeemzwegsakcosmxa) without founder approval.
-- Plan: Free (every store plan) — confirmed by founder, 29 Dec 2026.
-- An empty plan list gives the theme to every store plan, so a null list stops this file with an error.
-- Safe to run twice: an existing template with this name is left as it is.
do $$
declare
  plans text[] := '{}'::text[];
begin
  if plans is null then
    raise exception 'ZUREA was not added: choose its plans in this file first';
  end if;

  insert into public.templates (name, category, description, image_url, tags, preview_url, image_urls, is_featured, required_subscription_plans)
  select
    'ZUREA',
    'Fashion',
    'Minimal black-and-white fashion storefront with a campaign hero carousel, category promo cards, tabbed product grid, editorial product page, full cart page and matching cart drawer.',
    '/themes/zurea/preview.png',
    array['fashion', 'minimal', 'black-and-white', 'store', 'wishlist'],
    'https://demos.pixeocommerce.com/zurea/',
    array['/themes/zurea/preview.png'],
    false,
    plans
  where not exists (select 1 from public.templates t where lower(t.name) = lower('ZUREA'));
end
$$;
