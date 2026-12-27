-- Templates row for Fresh and Fit: free, every plan (no required plans).
-- Local migration file only. Run at release after the theme is live. Safe to run twice.
insert into public.templates (name, category, description, tags, required_subscription_plans)
select v.name, 'Fashion', v.description, v.tags, '{}'::text[]
from (values
  ('Fresh and Fit', 'A clean, simple clothing shop with a centred logo, category menu and every product on the homepage. Shoppers land straight on the products, filter by size and check out from the cart drawer.', array['Fashion','Activewear','Minimalist','Free Theme'])
) as v(name, description, tags)
where not exists (select 1 from public.templates t where lower(t.name) = lower(v.name));
