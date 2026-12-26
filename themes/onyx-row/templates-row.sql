-- Onyx Row templates row. FILE ONLY, NOT RUN. Do not run against live without founder approval.
-- Plan: Paid: Premium Store and up. The founder asked for one hair theme free and one paid without saying which;
-- this is our default and can be swapped on the "plans" line below.
-- An empty plan list gives the theme to EVERY plan, so a null list stops this file with an error.
-- Safe to run twice: an existing template with this name is left as it is.
do $$
declare
  plans text[] := array['premium-store']; -- swap: '{}'::text[] and set THEME_REQUIRED_TIER["onyx-row"] = 0 (now 2) in lib/billing/plans.ts
begin
  if plans is null then
    raise exception 'Onyx Row was not added: choose its plans in this file first';
  end if;

  insert into public.templates (name, category, description, image_url, tags, preview_url, image_urls, is_featured, required_subscription_plans)
  select
    'Onyx Row',
    'Beauty & Hair',
    'A sharp black and lilac store for hair, wigs and beauty, with tall headlines and square product cards.',
    '/themes/onyx-row/preview.png',
    array['hair', 'wigs', 'beauty', 'black', 'lilac'],
    'https://demos.pixeocommerce.com/onyxrow/',
    array['/themes/onyx-row/preview.png'],
    false,
    plans
  where not exists (select 1 from public.templates t where lower(t.name) = lower('Onyx Row'));
end
$$;
