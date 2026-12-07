# Motion (`motion`)

- **Look:** Form Hour activewear demo — white page, `#EDEDEB` surface, `#1F2421` text, `#222724` buttons, Barlow headings + Arimo body, square corners, solid buttons.
- **Tier:** Free (`minPlan: "Launch Store"`), `supportsReviews: false`.
- **Sections (demo order):** `announcement_bar`, `header` (text Search / Bag links), `hero` (`overlay-card` default), `service_features` (`strip` style), `featured_products` (3-up), `footer` (`minimal`).
- **Optional extras (off by default):** `brand_statement`, `collection_promo`, `newsletter`, `social_grid`.
- **Product page / cart:** shared `ProductDetailView` (thumbs-right gallery, button options, accordions, trust row, related products) and shared `CartDrawer` (free-delivery bar, upsell). Options live in `definition.ts`.
- **Fonts:** loaded from the heading/body font tokens by `components/themes/shared/ThemeFonts.tsx`.
- **Images:** demo photos in `public/themes/motion/`, used as replaceable section defaults.
- **Source:** signed-off Stage 1 demo `themes-demo/motion`.
