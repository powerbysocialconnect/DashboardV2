-- ZUREA template row (prepare only; run on TEST DB pixeocommerce-test first).
-- Tier / pricing is pending founder choice (free vs paid).
-- Live DB lsfyeemzwegsakcosmxa requires explicit founder approval.
INSERT INTO public.templates (
  name,
  slug,
  theme_code,
  description,
  tags,
  is_active
)
VALUES (
  'ZUREA',
  'zurea',
  'zurea',
  'Minimal black-and-white fashion storefront with a campaign hero carousel, category promo cards, tabbed product grid, editorial product page, full cart page and matching cart drawer.',
  ARRAY['fashion', 'minimal', 'black-and-white', 'store', 'wishlist'],
  true
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  theme_code = EXCLUDED.theme_code,
  description = EXCLUDED.description,
  tags = EXCLUDED.tags,
  is_active = EXCLUDED.is_active;
