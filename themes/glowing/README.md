# Glowing Theme (`glowing`)

- **Look:** Warm editorial storefront (`#F5F1EB` background, `#EDE8E0` surface, `#111111` text, `#C8B28A` accent, `Cormorant Garamond` + `Inter`, `16px` radius, `pill` buttons).
- **Target merchants:** Beauty, skincare, wellness, and boutique lifestyle brands (`minPlan: "Premium Store"`).
- **Tokens:** Full 11-key `--pc-*` vocabulary in `themes/glowing/definition.ts` (v3).
- **Sections:** `announcement_bar`, `header`, `hero` (`split` / `centered` / `minimal`), `brand_statement`, `service_features`, `logo_cloud`, `collection_promo`, `featured_products`, `newsletter`, `social_grid`, `footer` (with `showSocialLinks`).
- **Known limits:** All defaults are currency-neutral; `npm run theme:check` reports 0 findings.

## Theme contract

`npm run theme:contract` (part of `theme:check`) walks every registered theme and fails when:

- a declared section type has no renderer in `components/themes/sections/SectionRenderer.tsx`;
- a declared section field key is not read by that section's renderer (repeater item keys included);
- `brandingSpec.hero` exists without a hero section, or a hero section exists without `brandingSpec.hero`.

Header fields are skipped because the header is rendered globally. Footer and announcement-bar fields are checked against the theme's own `Footer.tsx` and the shared frame.
