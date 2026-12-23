-- Onyx Row templates row. FILE ONLY, NOT RUN. Do not run against live without founder approval.
-- Plan tier: to be decided. An empty or missing plan list gives the theme to EVERY plan,
-- so this file stops with an error until "plans" below is filled in.
-- Every plan on purpose: '{}'::text[]. Paid tiers: list the plan names inside array[...].
-- Safe to run twice: an existing template with this name is left as it is.
do $$
declare
  plans text[] := null; -- fill in once the founder has chosen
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
