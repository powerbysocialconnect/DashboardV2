-- Templates row for Overprint: free, every plan (no required plans).
-- Local migration file only. Run at release after the theme is live. Safe to run twice.
insert into public.templates (name, category, description, tags, required_subscription_plans)
select v.name, 'Streetwear', v.description, v.tags, '{}'::text[]
from (values
  ('Overprint', 'Loud streetwear storefront with scrolling announcements, drop grids and a quick cart drawer. Overprint starts with a clean white canvas, then prints over it in solid black ink: outlined headings with an off-register edge, halftone texture and chunky stamped buttons.', array['Streetwear','Apparel','Drop Store','Free Theme'])
) as v(name, description, tags)
where not exists (select 1 from public.templates t where lower(t.name) = lower(v.name));
