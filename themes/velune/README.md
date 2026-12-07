# Velune (`velune`)

- **Look:** Velune Strand hair & beauty demo — `#F7F3F9` page, `#E3D3F2` surface, `#2A1A35` text, `#331E40` buttons, Gelasio headings + Arimo body, pill buttons.
- **Tier:** Free (`minPlan: "Launch Store"`), `supportsReviews: false`.
- **Sections (demo order):** `announcement_bar`, `header` (text Search / Bag links), `hero` (`split` default), `service_features` (`strip` style), `featured_products` (3-up), `footer` (`minimal`).
- **Optional extras (off by default):** `brand_statement`, `collection_promo`, `newsletter`, `social_grid`.
- **Product page / cart:** shared `ProductDetailView` (thumbs-left gallery, button options, accordions, trust row, related products) and shared `CartDrawer` (free-delivery bar, upsell). Options live in `definition.ts`.
- **Fonts:** loaded from the heading/body font tokens by `components/themes/shared/ThemeFonts.tsx`.
- **Images:** demo photos in `public/themes/velune/`, used as replaceable section defaults.
- **Source:** signed-off Stage 1 demo `themes-demo/velune`.
