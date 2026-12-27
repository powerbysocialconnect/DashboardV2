-- Templates rows for Stillblock and Kerbline: free, every plan (no required plans).
-- Run at release only, after the themes are live. Safe to run twice.
insert into public.templates (name, category, description, tags, required_subscription_plans)
select v.name, 'Streetwear', v.description, v.tags, '{}'::text[]
from (values
  ('Stillblock', 'Catalogue-first monochrome streetwear storefront with Light and Dark modes. A stripped-back, grid-first streetwear theme built to put your products front and centre from the very first scroll.', array['Streetwear','Minimalist','Catalogue-First','Free']),
  ('Kerbline', 'Editorial streetwear storefront with electric-lime accents and campaign drops. A bold, drop-led streetwear theme pairing campaign storytelling with sharp studio product grids and electric-lime accents.', array['Streetwear','Editorial','Drops','Free']),
  ('Overprint', 'Loud streetwear storefront with scrolling announcements, drop grids and a quick cart drawer. Overprint starts with a clean white canvas, then prints over it in solid black ink: outlined headings with an off-register edge, halftone texture and chunky stamped buttons.', array['Streetwear','Apparel','Drop Store','Free Theme'])
) as v(name, description, tags)
where not exists (select 1 from public.templates t where lower(t.name) = lower(v.name));
